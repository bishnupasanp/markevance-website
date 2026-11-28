-- Portal phases 1 and 2. Apply once, after schema.sql and admin.sql.
--
-- Security model
--   * Every table has row-level security. Browser roles get no rights unless a
--     policy grants them; anon gets nothing at all.
--   * Owner      = a row in portal_private.admins (portal_is_admin()).
--   * Staff      = a row in portal_private.staff (strategist or sdr), scoped to
--                  the clients listed in portal_private.staff_clients.
--   * Client     = a row in portal_memberships, with role 'admin' (may approve,
--                  record meeting outcomes, raise requests) or 'viewer' (read-only).
--   * Client writes only go through security-definer functions that validate the
--     input, check the caller and rate-limit. Clients cannot write tables directly.
--   * Every change to portal data is written to an append-only audit log that
--     only the owner can read.
--   * Files live in the private `portal-files` bucket under `<client_id>/...`.
--     A client can download a file only once it is attached to a published
--     report, a visible document or an approval for their own workspace.
begin;

do $$
begin
  if to_regclass('public.portal_meetings') is not null then
    raise exception 'phase-1-2.sql has already been applied.';
  end if;
  if to_regclass('portal_private.admins') is null then
    raise exception 'Apply schema.sql and admin.sql first.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Roles and access helpers
-- ---------------------------------------------------------------------------

create table portal_private.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('strategist', 'sdr')),
  created_at timestamptz not null default now()
);
create table portal_private.staff_clients (
  user_id uuid not null references portal_private.staff(user_id) on delete cascade,
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  primary key (user_id, client_id)
);
create index staff_clients_client_id_idx on portal_private.staff_clients(client_id);
alter table portal_private.staff enable row level security;
alter table portal_private.staff_clients enable row level security;
revoke all on portal_private.staff, portal_private.staff_clients from public, anon, authenticated;

alter table public.portal_memberships
  add column role text not null default 'admin' check (role in ('admin', 'viewer'));

-- Returns 'owner', 'strategist', 'sdr' or null for the caller.
create function public.portal_staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from portal_private.admins where user_id = (select auth.uid())) then 'owner'
    else (select role from portal_private.staff where user_id = (select auth.uid()))
  end;
$$;

create function public.portal_is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.portal_staff_role() is not null;
$$;

-- Owner, or a strategist who may create and edit leads.
create function public.portal_can_manage_leads() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.portal_staff_role() in ('owner', 'strategist'), false);
$$;

-- Staff assigned to the client, with one of the given roles (owner always passes).
create function portal_private.staff_on_client(p_client_id uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.portal_is_admin() or exists (
    select 1 from portal_private.staff s
    join portal_private.staff_clients sc on sc.user_id = s.user_id
    where s.user_id = (select auth.uid()) and sc.client_id = p_client_id and s.role = any(p_roles)
  );
$$;

-- Plan and publish for a client: owner or assigned strategist.
create function public.portal_can_manage(p_client_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.staff_on_client(p_client_id, array['strategist']);
$$;

-- Work on meetings and briefs: owner, assigned strategist or assigned SDR.
create function public.portal_can_brief(p_client_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.staff_on_client(p_client_id, array['strategist', 'sdr']);
$$;

create function public.portal_is_member(p_client_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.portal_memberships
    where client_id = p_client_id and user_id = (select auth.uid()));
$$;

create function public.portal_is_client_admin(p_client_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.portal_memberships
    where client_id = p_client_id and user_id = (select auth.uid()) and role = 'admin');
$$;

-- Any legitimate reader of a client's workspace.
create function public.portal_can_read(p_client_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.portal_can_brief(p_client_id) or public.portal_is_member(p_client_id);
$$;

revoke all on function portal_private.staff_on_client(uuid, text[]) from public, anon, authenticated;
revoke all on function public.portal_staff_role(), public.portal_is_staff(), public.portal_can_manage_leads(),
  public.portal_can_manage(uuid), public.portal_can_brief(uuid), public.portal_is_member(uuid),
  public.portal_is_client_admin(uuid), public.portal_can_read(uuid) from public, anon;
grant execute on function public.portal_staff_role(), public.portal_is_staff(), public.portal_can_manage_leads(),
  public.portal_can_manage(uuid), public.portal_can_brief(uuid), public.portal_is_member(uuid),
  public.portal_is_client_admin(uuid), public.portal_can_read(uuid) to authenticated;

-- Assigned staff can now read the existing workspace tables too.
alter policy "Read assigned clients" on public.portal_clients using ((select public.portal_can_read(id)));
alter policy "Read assigned reporting" on public.portal_snapshots using ((select public.portal_can_read(client_id)));
alter policy "Client task reading" on public.portal_tasks using ((select public.portal_can_read(client_id)));
alter policy "Client connection reading" on public.portal_connections using ((select public.portal_can_read(client_id)));
alter policy "Read own memberships" on public.portal_memberships using (
  user_id = (select auth.uid()) or (select public.portal_can_manage(client_id))
);
-- Assigned strategists maintain the work plan alongside the owner.
alter policy "Admin task creation" on public.portal_tasks with check ((select public.portal_can_manage(client_id)));
alter policy "Admin task editing" on public.portal_tasks
  using ((select public.portal_can_manage(client_id))) with check ((select public.portal_can_manage(client_id)));
alter policy "Admin task removal" on public.portal_tasks using ((select public.portal_can_manage(client_id)));
alter table public.portal_tasks add column assigned_to uuid references auth.users(id) on delete set null;

-- ---------------------------------------------------------------------------
-- Shared triggers: server-managed columns, frozen ownership, rate limits
-- ---------------------------------------------------------------------------

create function portal_private.stamp_creator() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_by := (select auth.uid());
  new.created_at := clock_timestamp();
  return new;
end;
$$;

create function portal_private.freeze_client() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.client_id is distinct from old.client_id then
    raise exception 'A record cannot move to another workspace.';
  end if;
  return new;
end;
$$;

create function portal_private.check_client_file() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.file_path is not null and (
    split_part(new.file_path, '/', 1) <> new.client_id::text
    or new.file_path !~ '^[0-9a-f-]{36}/[A-Za-z0-9][A-Za-z0-9._-]{0,179}$'
  ) then
    raise exception 'Files must be stored in this workspace''s folder.';
  end if;
  return new;
end;
$$;

create table portal_private.rate_events (
  key text not null,
  at timestamptz not null default now()
);
create index rate_events_key_at_idx on portal_private.rate_events(key, at);
alter table portal_private.rate_events enable row level security;
revoke all on portal_private.rate_events from public, anon, authenticated;

create function portal_private.rate_limit(p_key text, p_max integer, p_window interval) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_key, 3));
  delete from portal_private.rate_events where key = p_key and at < now() - p_window;
  if (select count(*) from portal_private.rate_events where key = p_key) >= p_max then
    raise exception 'Too many changes in a short time. Try again later.';
  end if;
  insert into portal_private.rate_events(key) values (p_key);
end;
$$;

revoke all on function portal_private.stamp_creator(), portal_private.freeze_client(),
  portal_private.check_client_file(), portal_private.rate_limit(text, integer, interval)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Audit log (append-only, owner-readable)
-- ---------------------------------------------------------------------------

create table portal_private.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  actor uuid,
  actor_role text,
  table_name text not null,
  operation text not null,
  row_id text,
  client_id uuid,
  changed text[]
);
create index audit_log_client_at_idx on portal_private.audit_log(client_id, at desc);
alter table portal_private.audit_log enable row level security;
revoke all on portal_private.audit_log from public, anon, authenticated;

-- Records who changed which columns. Values are not copied, so prospect and
-- client personal data does not spread into the log.
create function portal_private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  new_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  row_data jsonb := coalesce(new_row, old_row);
  keys text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into keys from jsonb_object_keys(new_row) k
    where new_row->k is distinct from old_row->k and k not in ('updated_at');
    if keys is null then return null; end if;
  end if;
  insert into portal_private.audit_log(actor, actor_role, table_name, operation, row_id, client_id, changed)
  values (
    (select auth.uid()),
    coalesce(public.portal_staff_role(), case when (select auth.uid()) is null then 'system' else 'client' end),
    tg_table_name, lower(tg_op),
    coalesce(row_data->>'id', row_data->>'user_id', row_data->>'campaign_id'),
    case when row_data ? 'client_id' then (row_data->>'client_id')::uuid
         when tg_table_name = 'portal_clients' then (row_data->>'id')::uuid end,
    keys
  );
  return null;
end;
$$;
revoke all on function portal_private.audit() from public, anon, authenticated;

create function public.portal_audit_entries(p_client_id uuid default null, p_limit integer default 100)
returns table(at timestamptz, actor_email text, actor_role text, table_name text, operation text,
  row_id text, client_id uuid, changed text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  return query
    select l.at, u.email::text, l.actor_role, l.table_name, l.operation, l.row_id, l.client_id, l.changed
    from portal_private.audit_log l left join auth.users u on u.id = l.actor
    where p_client_id is null or l.client_id = p_client_id
    order by l.at desc
    limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;
revoke all on function public.portal_audit_entries(uuid, integer) from public, anon;
grant execute on function public.portal_audit_entries(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Phase 1 tables
-- ---------------------------------------------------------------------------

-- Inbound leads, copied from Formspree (by hand or CSV) and triaged. Staff only.
create table public.portal_leads (
  id uuid primary key default gen_random_uuid(),
  external_id text unique check (length(external_id) between 1 and 120),
  received_on date not null default current_date,
  name text not null check (length(trim(name)) between 1 and 120),
  email text check (email is null or (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  phone text check (length(phone) <= 40),
  company text not null check (length(trim(company)) between 1 and 160),
  website text check (website is null or website ~ '^https?://[^[:space:]]{3,250}$'),
  sector text check (length(sector) <= 80),
  budget_band text check (budget_band in ('under_50k', '50k_100k', '100k_200k', '200k_plus', 'not_sure')),
  problem text check (length(problem) <= 4000),
  source text not null default 'formspree'
    check (source in ('formspree', 'whatsapp', 'email', 'referral', 'outbound', 'event', 'other')),
  triage text not null default 'new' check (triage in ('new', 'go', 'investigate', 'nurture', 'disqualify')),
  triage_reason text check (length(triage_reason) <= 1000),
  missing_evidence text check (length(missing_evidence) <= 1000),
  owner_id uuid references auth.users(id) on delete set null,
  next_step text check (length(next_step) <= 500),
  next_step_on date,
  converted_client_id uuid references public.portal_clients(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The business canon requires a recorded reason for every triage decision.
  check (triage = 'new' or length(trim(coalesce(triage_reason, ''))) > 0)
);
create index portal_leads_triage_idx on public.portal_leads(triage, received_on desc);

create table public.portal_engagements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  model text not null check (model in ('growth_foundation', 'lead_generation_engine', 'b2b_pipeline_engine', 'add_on')),
  title text not null check (length(trim(title)) between 1 and 160),
  status text not null default 'proposed' check (status in ('proposed', 'active', 'paused', 'ended')),
  start_date date,
  end_date date,
  scope_summary text check (length(scope_summary) <= 4000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index portal_engagements_client_idx on public.portal_engagements(client_id);

-- A booked meeting and its handoff brief. Clients see it once published.
create table public.portal_meetings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  engagement_id uuid references public.portal_engagements(id) on delete set null,
  account_name text not null check (length(trim(account_name)) between 1 and 160),
  account_details text check (length(account_details) <= 500),
  contact_name text not null check (length(trim(contact_name)) between 1 and 120),
  contact_role text check (length(contact_role) <= 120),
  contact_email text check (contact_email is null or (length(contact_email) <= 254 and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  contact_phone text check (length(contact_phone) <= 40),
  source text check (length(source) <= 160),
  why_now text check (length(why_now) <= 2000),
  need text check (length(need) <= 500),
  budget text check (length(budget) <= 500),
  authority text check (length(authority) <= 500),
  timeline text check (length(timeline) <= 500),
  context text check (length(context) <= 4000),
  scheduled_at timestamptz not null,
  meeting_link text check (meeting_link is null or meeting_link ~ '^https://[^[:space:]]{3,500}$'),
  client_owner text check (length(client_owner) <= 120),
  status text not null default 'booked'
    check (status in ('booked', 'rescheduled', 'cancelled', 'attended', 'no_show', 'opportunity', 'not_fit')),
  outcome_note text check (length(outcome_note) <= 1000),
  outcome_by uuid references auth.users(id) on delete set null,
  outcome_at timestamptz,
  published boolean not null default false,
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index portal_meetings_client_time_idx on public.portal_meetings(client_id, scheduled_at desc);

-- One row per client per calendar month. Booked, attended and opportunity stay separate.
create table public.portal_monthly_metrics (
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  leads integer not null default 0 check (leads >= 0),
  qualified integer not null default 0 check (qualified >= 0),
  booked integer not null default 0 check (booked >= 0),
  attended integer not null default 0 check (attended >= 0),
  opportunities integer not null default 0 check (opportunities >= 0),
  ad_spend numeric(14, 2) check (ad_spend >= 0),
  currency text not null default 'NPR' check (currency in ('NPR', 'USD', 'INR')),
  notes text check (length(notes) <= 2000),
  source text not null default 'manual' check (source in ('manual', 'csv', 'sync')),
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (client_id, month),
  check (qualified <= leads and attended <= booked)
);

create table public.portal_reports (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  title text not null check (length(trim(title)) between 1 and 160),
  what_happened text check (length(what_happened) <= 2000),
  why_it_happened text check (length(why_it_happened) <= 2000),
  what_we_learned text check (length(what_we_learned) <= 2000),
  what_changes text check (length(what_changes) <= 2000),
  needs_from_client text check (length(needs_from_client) <= 2000),
  file_path text,
  published boolean not null default false,
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);
create index portal_reports_client_idx on public.portal_reports(client_id, period_end desc);

create table public.portal_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  kind text not null check (kind in ('proposal', 'scope', 'contract', 'invoice', 'brand_asset', 'other')),
  title text not null check (length(trim(title)) between 1 and 160),
  file_path text not null,
  visible_to_client boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index portal_documents_client_idx on public.portal_documents(client_id);

create table public.portal_onboarding_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 200),
  detail text check (length(detail) <= 1000),
  category text not null default 'other' check (category in ('contract', 'kickoff', 'definitions', 'access', 'people', 'other')),
  owner text not null check (owner in ('client', 'markevance')),
  position integer not null default 0,
  help_url text check (help_url is null or help_url ~ '^https://[^[:space:]]{3,500}$'),
  done boolean not null default false,
  done_at timestamptz,
  done_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index portal_onboarding_client_idx on public.portal_onboarding_items(client_id, position);

-- ---------------------------------------------------------------------------
-- Phase 2 tables
-- ---------------------------------------------------------------------------

create table public.portal_approvals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  kind text not null check (kind in ('ad_creative', 'landing_page', 'email_sequence', 'linkedin_sequence', 'content', 'other')),
  title text not null check (length(trim(title)) between 1 and 160),
  description text check (length(description) <= 4000),
  preview_url text check (preview_url is null or preview_url ~ '^https://[^[:space:]]{3,500}$'),
  file_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'changes_requested', 'withdrawn')),
  due_on date,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (length(decision_note) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index portal_approvals_client_idx on public.portal_approvals(client_id, status);

create table public.portal_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  body text check (length(body) <= 4000),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'waiting_on_client', 'done', 'closed')),
  assigned_to uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index portal_requests_client_idx on public.portal_requests(client_id, status);

-- Comments on approvals and requests only; both are always visible to the client.
create table public.portal_comments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  subject_type text not null check (subject_type in ('approval', 'request')),
  subject_id uuid not null,
  author_id uuid references auth.users(id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index portal_comments_subject_idx on public.portal_comments(subject_type, subject_id, created_at);

create table public.portal_campaigns (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  channel text not null check (channel in ('google_ads', 'meta', 'linkedin', 'tiktok', 'seo', 'email', 'outbound', 'other')),
  name text not null check (length(trim(name)) between 1 and 160),
  objective text check (length(objective) <= 500),
  status text not null default 'planned' check (status in ('planned', 'live', 'paused', 'ended')),
  start_date date,
  end_date date,
  monthly_budget numeric(14, 2) check (monthly_budget >= 0),
  currency text not null default 'NPR' check (currency in ('NPR', 'USD', 'INR')),
  notes text check (length(notes) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index portal_campaigns_client_idx on public.portal_campaigns(client_id);

create table public.portal_campaign_months (
  campaign_id uuid not null references public.portal_campaigns(id) on delete cascade,
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  spend numeric(14, 2) not null default 0 check (spend >= 0),
  impressions bigint check (impressions >= 0),
  clicks bigint check (clicks >= 0),
  leads integer check (leads >= 0),
  qualified integer check (qualified >= 0),
  updated_at timestamptz not null default now(),
  primary key (campaign_id, month)
);
create index portal_campaign_months_client_idx on public.portal_campaign_months(client_id);

-- Agreed ICP and lead definitions. Append-only: each change is a new version.
create table public.portal_definitions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  version integer not null check (version >= 1),
  icp text check (length(icp) <= 4000),
  lead_definition text check (length(lead_definition) <= 4000),
  qualified_definition text check (length(qualified_definition) <= 4000),
  meeting_definition text check (length(meeting_definition) <= 4000),
  opportunity_definition text check (length(opportunity_definition) <= 4000),
  agreed_on date,
  agreed_by_name text check (length(agreed_by_name) <= 120),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (client_id, version)
);

create table public.portal_content_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  channel text not null check (channel in ('blog', 'linkedin', 'facebook', 'instagram', 'tiktok', 'youtube', 'email', 'landing_page', 'other')),
  status text not null default 'idea' check (status in ('idea', 'drafting', 'in_review', 'scheduled', 'published')),
  owner_name text check (length(owner_name) <= 120),
  publish_on date,
  url text check (url is null or url ~ '^https://[^[:space:]]{3,500}$'),
  notes text check (length(notes) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index portal_content_client_idx on public.portal_content_items(client_id, publish_on);

-- Staff effort per client per week, to see over-servicing. Staff only.
create table public.portal_effort_entries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_of date not null check (extract(isodow from week_of) = 1),
  hours numeric(5, 2) not null check (hours > 0 and hours <= 80),
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index portal_effort_client_week_idx on public.portal_effort_entries(client_id, week_of);

-- Internal templates and reusable assets. Staff only. Files live under library/.
create table public.portal_library_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('template', 'asset')),
  title text not null check (length(trim(title)) between 1 and 160),
  description text check (length(description) <= 2000),
  file_path text check (file_path is null or file_path ~ '^library/[A-Za-z0-9][A-Za-z0-9._-]{0,179}$'),
  url text check (url is null or url ~ '^https://[^[:space:]]{3,500}$'),
  tags text[] not null default '{}' check (cardinality(tags) <= 12),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  -- updated_at
  foreach t in array array['portal_leads', 'portal_engagements', 'portal_meetings', 'portal_monthly_metrics',
    'portal_reports', 'portal_documents', 'portal_onboarding_items', 'portal_approvals', 'portal_requests',
    'portal_campaigns', 'portal_campaign_months', 'portal_content_items', 'portal_effort_entries',
    'portal_library_items'] loop
    execute format('create trigger %I before update on public.%I for each row execute function portal_private.touch_updated_at()', t || '_touch', t);
  end loop;
  -- created_by / created_at are set by the server, never by the browser
  foreach t in array array['portal_leads', 'portal_engagements', 'portal_meetings', 'portal_reports',
    'portal_documents', 'portal_approvals', 'portal_requests', 'portal_campaigns', 'portal_definitions',
    'portal_content_items', 'portal_library_items'] loop
    execute format('create trigger %I before insert on public.%I for each row execute function portal_private.stamp_creator()', t || '_creator', t);
  end loop;
  -- records never move between workspaces
  foreach t in array array['portal_engagements', 'portal_meetings', 'portal_monthly_metrics', 'portal_reports',
    'portal_documents', 'portal_onboarding_items', 'portal_approvals', 'portal_requests', 'portal_comments',
    'portal_campaigns', 'portal_campaign_months', 'portal_definitions', 'portal_content_items',
    'portal_effort_entries', 'portal_tasks'] loop
    execute format('create trigger %I before update on public.%I for each row execute function portal_private.freeze_client()', t || '_freeze', t);
  end loop;
  -- attached files must sit in the workspace's own folder
  foreach t in array array['portal_reports', 'portal_documents', 'portal_approvals'] loop
    execute format('create trigger %I before insert or update of file_path, client_id on public.%I for each row execute function portal_private.check_client_file()', t || '_file', t);
  end loop;
  -- audit everything, including the existing tables
  foreach t in array array['portal_clients', 'portal_memberships', 'portal_tasks', 'portal_connections',
    'portal_leads', 'portal_engagements', 'portal_meetings', 'portal_monthly_metrics', 'portal_reports',
    'portal_documents', 'portal_onboarding_items', 'portal_approvals', 'portal_requests', 'portal_comments',
    'portal_campaigns', 'portal_campaign_months', 'portal_definitions', 'portal_content_items',
    'portal_effort_entries', 'portal_library_items'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function portal_private.audit()', t || '_audit', t);
  end loop;
end;
$$;

create function portal_private.meeting_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.published and (tg_op = 'INSERT' or not old.published) then
    new.published_at := clock_timestamp();
  elsif not new.published then
    new.published_at := null;
  end if;
  if new.engagement_id is not null and not exists (
    select 1 from public.portal_engagements e where e.id = new.engagement_id and e.client_id = new.client_id
  ) then
    raise exception 'The engagement belongs to another workspace.';
  end if;
  return new;
end;
$$;
create trigger portal_meetings_rules before insert or update on public.portal_meetings
  for each row execute function portal_private.meeting_rules();

create function portal_private.publish_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.published and (tg_op = 'INSERT' or not old.published) then new.published_at := clock_timestamp();
  elsif not new.published then new.published_at := null;
  end if;
  return new;
end;
$$;
create trigger portal_reports_publish before insert or update on public.portal_reports
  for each row execute function portal_private.publish_stamp();

-- Only the client can approve or request changes, through portal_decide_approval().
create function portal_private.approval_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('portal.client_decision', true), '') <> 'on' then
    if new.status in ('approved', 'changes_requested')
       and (tg_op = 'INSERT' or new.status is distinct from old.status) then
      raise exception 'Only the client can approve or request changes.';
    end if;
    if tg_op = 'INSERT' then
      new.decided_by := null; new.decided_at := null; new.decision_note := null;
    elsif new.decided_by is distinct from old.decided_by or new.decided_at is distinct from old.decided_at
       or new.decision_note is distinct from old.decision_note then
      raise exception 'Decisions are recorded by the client.';
    end if;
  end if;
  -- Re-sending a revised item clears the earlier decision.
  if tg_op = 'UPDATE' and new.status = 'pending' and old.status <> 'pending' then
    new.decided_by := null; new.decided_at := null; new.decision_note := null;
  end if;
  return new;
end;
$$;
create trigger portal_approvals_rules before insert or update on public.portal_approvals
  for each row execute function portal_private.approval_rules();

create function portal_private.campaign_month_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  select c.client_id into new.client_id from public.portal_campaigns c where c.id = new.campaign_id;
  if new.client_id is null then raise exception 'Campaign unavailable.'; end if;
  return new;
end;
$$;
create trigger portal_campaign_months_rules before insert or update on public.portal_campaign_months
  for each row execute function portal_private.campaign_month_rules();

create function portal_private.effort_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.portal_is_admin() then new.user_id := (select auth.uid()); end if;
  return new;
end;
$$;
create trigger portal_effort_rules before insert or update on public.portal_effort_entries
  for each row execute function portal_private.effort_rules();

revoke all on function portal_private.meeting_rules(), portal_private.publish_stamp(),
  portal_private.approval_rules(), portal_private.campaign_month_rules(), portal_private.effort_rules()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Privileges and row-level security
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['portal_leads', 'portal_engagements', 'portal_meetings', 'portal_monthly_metrics',
    'portal_reports', 'portal_documents', 'portal_onboarding_items', 'portal_approvals', 'portal_requests',
    'portal_comments', 'portal_campaigns', 'portal_campaign_months', 'portal_definitions',
    'portal_content_items', 'portal_effort_entries', 'portal_library_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  -- Tables staff edit directly (each still guarded by the policies below).
  foreach t in array array['portal_leads', 'portal_engagements', 'portal_meetings', 'portal_monthly_metrics',
    'portal_reports', 'portal_documents', 'portal_onboarding_items', 'portal_approvals', 'portal_requests',
    'portal_campaigns', 'portal_campaign_months', 'portal_content_items', 'portal_effort_entries',
    'portal_library_items'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;
-- Definitions and comments are append-only and written through functions.

-- Leads: staff read; owner and strategists edit; only the owner deletes.
create policy "Staff read leads" on public.portal_leads for select to authenticated
  using ((select public.portal_is_staff()));
create policy "Lead managers add leads" on public.portal_leads for insert to authenticated
  with check ((select public.portal_can_manage_leads()));
create policy "Lead managers edit leads" on public.portal_leads for update to authenticated
  using ((select public.portal_can_manage_leads())) with check ((select public.portal_can_manage_leads()));
create policy "Owner deletes leads" on public.portal_leads for delete to authenticated
  using ((select public.portal_is_admin()));

-- Workspace tables managed by owner/strategist, readable by the workspace.
do $$
declare t text;
begin
  foreach t in array array['portal_engagements', 'portal_onboarding_items', 'portal_approvals',
    'portal_campaigns', 'portal_campaign_months', 'portal_content_items'] loop
    execute format('create policy "Workspace reads" on public.%I for select to authenticated using ((select public.portal_can_read(client_id)))', t);
    execute format('create policy "Managers add" on public.%I for insert to authenticated with check ((select public.portal_can_manage(client_id)))', t);
    execute format('create policy "Managers edit" on public.%I for update to authenticated using ((select public.portal_can_manage(client_id))) with check ((select public.portal_can_manage(client_id)))', t);
    execute format('create policy "Managers remove" on public.%I for delete to authenticated using ((select public.portal_can_manage(client_id)))', t);
  end loop;
  -- Published-only for clients; staff see drafts.
  foreach t in array array['portal_monthly_metrics', 'portal_reports'] loop
    execute format('create policy "Published reads" on public.%I for select to authenticated using ((select public.portal_can_brief(client_id)) or (published and (select public.portal_is_member(client_id))))', t);
    execute format('create policy "Managers add" on public.%I for insert to authenticated with check ((select public.portal_can_manage(client_id)))', t);
    execute format('create policy "Managers edit" on public.%I for update to authenticated using ((select public.portal_can_manage(client_id))) with check ((select public.portal_can_manage(client_id)))', t);
    execute format('create policy "Managers remove" on public.%I for delete to authenticated using ((select public.portal_can_manage(client_id)))', t);
  end loop;
end;
$$;

create policy "Visible documents" on public.portal_documents for select to authenticated
  using ((select public.portal_can_brief(client_id)) or (visible_to_client and (select public.portal_is_member(client_id))));
create policy "Managers add" on public.portal_documents for insert to authenticated
  with check ((select public.portal_can_manage(client_id)));
create policy "Managers edit" on public.portal_documents for update to authenticated
  using ((select public.portal_can_manage(client_id))) with check ((select public.portal_can_manage(client_id)));
create policy "Managers remove" on public.portal_documents for delete to authenticated
  using ((select public.portal_can_manage(client_id)));

-- Meetings: SDRs and strategists write briefs; clients read published ones.
create policy "Published meetings" on public.portal_meetings for select to authenticated
  using ((select public.portal_can_brief(client_id)) or (published and (select public.portal_is_member(client_id))));
create policy "Briefers add" on public.portal_meetings for insert to authenticated
  with check ((select public.portal_can_brief(client_id)));
create policy "Briefers edit" on public.portal_meetings for update to authenticated
  using ((select public.portal_can_brief(client_id))) with check ((select public.portal_can_brief(client_id)));
create policy "Managers remove" on public.portal_meetings for delete to authenticated
  using ((select public.portal_can_manage(client_id)));

-- Requests: the workspace reads; staff update; clients create through a function.
create policy "Workspace reads" on public.portal_requests for select to authenticated
  using ((select public.portal_can_read(client_id)));
create policy "Staff add" on public.portal_requests for insert to authenticated
  with check ((select public.portal_can_brief(client_id)));
create policy "Staff edit" on public.portal_requests for update to authenticated
  using ((select public.portal_can_brief(client_id))) with check ((select public.portal_can_brief(client_id)));
create policy "Managers remove" on public.portal_requests for delete to authenticated
  using ((select public.portal_can_manage(client_id)));

create policy "Workspace reads" on public.portal_comments for select to authenticated
  using ((select public.portal_can_read(client_id)));
create policy "Workspace reads" on public.portal_definitions for select to authenticated
  using ((select public.portal_can_read(client_id)));

-- Effort: staff see their own; owner and the client's strategist see all for that client.
create policy "Staff read effort" on public.portal_effort_entries for select to authenticated
  using (user_id = (select auth.uid()) or (select public.portal_can_manage(client_id)));
create policy "Staff log effort" on public.portal_effort_entries for insert to authenticated
  with check ((select public.portal_can_brief(client_id)) and (user_id = (select auth.uid()) or (select public.portal_is_admin())));
create policy "Staff edit own effort" on public.portal_effort_entries for update to authenticated
  using (user_id = (select auth.uid()) or (select public.portal_is_admin()))
  with check ((select public.portal_can_brief(client_id)) and (user_id = (select auth.uid()) or (select public.portal_is_admin())));
create policy "Staff remove own effort" on public.portal_effort_entries for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.portal_is_admin()));

create policy "Staff read library" on public.portal_library_items for select to authenticated
  using ((select public.portal_is_staff()));
create policy "Lead managers add library" on public.portal_library_items for insert to authenticated
  with check ((select public.portal_can_manage_leads()));
create policy "Lead managers edit library" on public.portal_library_items for update to authenticated
  using ((select public.portal_can_manage_leads())) with check ((select public.portal_can_manage_leads()));
create policy "Owner removes library" on public.portal_library_items for delete to authenticated
  using ((select public.portal_is_admin()));

-- ---------------------------------------------------------------------------
-- Functions for client actions and owner administration
-- ---------------------------------------------------------------------------

-- Client admin records what happened at a published meeting.
create function public.portal_record_meeting_outcome(p_meeting_id uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.portal_meetings;
begin
  select * into m from public.portal_meetings where id = p_meeting_id for update;
  if m.id is null or not (m.published and public.portal_is_client_admin(m.client_id)) then
    raise exception 'Meeting unavailable.';
  end if;
  if p_status not in ('attended', 'no_show', 'opportunity', 'not_fit') then
    raise exception 'Choose attended, no-show, opportunity or not a fit.';
  end if;
  if length(p_note) > 1000 then raise exception 'Keep the note under 1,000 characters.'; end if;
  perform portal_private.rate_limit('outcome:' || (select auth.uid())::text, 60, interval '1 hour');
  update public.portal_meetings
    set status = p_status, outcome_note = nullif(trim(p_note), ''), outcome_by = (select auth.uid()), outcome_at = now()
    where id = p_meeting_id;
end;
$$;

-- Client admin ticks off a checklist item that belongs to the client.
create function public.portal_set_onboarding_done(p_item_id uuid, p_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare i public.portal_onboarding_items;
begin
  select * into i from public.portal_onboarding_items where id = p_item_id for update;
  if i.id is null or not (public.portal_can_manage(i.client_id)
     or (i.owner = 'client' and public.portal_is_client_admin(i.client_id))) then
    raise exception 'Checklist item unavailable.';
  end if;
  perform portal_private.rate_limit('onboarding:' || (select auth.uid())::text, 120, interval '1 hour');
  update public.portal_onboarding_items
    set done = coalesce(p_done, false),
        done_at = case when p_done then now() end,
        done_by = case when p_done then (select auth.uid()) end
    where id = p_item_id;
end;
$$;

-- Adds the standard onboarding checklist to an empty workspace.
create function public.portal_seed_onboarding(p_client_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare added integer;
begin
  if not public.portal_can_manage(p_client_id) then raise insufficient_privilege; end if;
  if exists (select 1 from public.portal_onboarding_items where client_id = p_client_id) then return 0; end if;
  insert into public.portal_onboarding_items(client_id, label, category, owner, position) values
    (p_client_id, 'Contract signed', 'contract', 'client', 10),
    (p_client_id, 'Kickoff call held', 'kickoff', 'markevance', 20),
    (p_client_id, 'ICP and qualification criteria agreed', 'definitions', 'client', 30),
    (p_client_id, 'Ad accounts shared with Markevance (you stay the owner)', 'access', 'client', 40),
    (p_client_id, 'GA4 editor access granted', 'access', 'client', 50),
    (p_client_id, 'CRM user seat created for Markevance', 'access', 'client', 60),
    (p_client_id, 'Sales owner (closer) named', 'people', 'client', 70);
  get diagnostics added = row_count;
  return added;
end;
$$;

-- Client admin approves or asks for changes on a pending item.
create function public.portal_decide_approval(p_approval_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.portal_approvals;
begin
  select * into a from public.portal_approvals where id = p_approval_id for update;
  if a.id is null or not public.portal_is_client_admin(a.client_id) then raise exception 'Approval unavailable.'; end if;
  if a.status <> 'pending' then raise exception 'This item has already been decided.'; end if;
  if p_decision not in ('approved', 'changes_requested') then raise exception 'Approve or request changes.'; end if;
  if p_decision = 'changes_requested' and length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'Say what should change.';
  end if;
  if length(p_note) > 2000 then raise exception 'Keep the note under 2,000 characters.'; end if;
  perform portal_private.rate_limit('approval:' || (select auth.uid())::text, 60, interval '1 hour');
  perform set_config('portal.client_decision', 'on', true);
  update public.portal_approvals
    set status = p_decision, decided_by = (select auth.uid()), decided_at = now(), decision_note = nullif(trim(p_note), '')
    where id = p_approval_id;
  perform set_config('portal.client_decision', '', true);
end;
$$;

-- Client admin raises a request instead of a WhatsApp message.
create function public.portal_create_request(p_client_id uuid, p_title text, p_body text, p_priority text default 'normal')
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if not (public.portal_is_client_admin(p_client_id) or public.portal_can_brief(p_client_id)) then
    raise exception 'Workspace unavailable.';
  end if;
  perform portal_private.rate_limit('request:' || (select auth.uid())::text, 20, interval '1 day');
  insert into public.portal_requests(client_id, title, body, priority)
    values (p_client_id, trim(p_title), nullif(trim(p_body), ''), coalesce(p_priority, 'normal'))
    returning id into new_id;
  return new_id;
end;
$$;

-- Client admin closes their own request.
create function public.portal_close_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.portal_requests;
begin
  select * into r from public.portal_requests where id = p_request_id for update;
  if r.id is null or not (public.portal_is_client_admin(r.client_id) or public.portal_can_brief(r.client_id)) then
    raise exception 'Request unavailable.';
  end if;
  update public.portal_requests set status = 'closed' where id = p_request_id;
end;
$$;

create function public.portal_add_comment(p_subject_type text, p_subject_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_client uuid; new_id uuid;
begin
  if p_subject_type = 'approval' then
    select client_id into target_client from public.portal_approvals where id = p_subject_id;
  elsif p_subject_type = 'request' then
    select client_id into target_client from public.portal_requests where id = p_subject_id;
  else
    raise exception 'Comments are available on approvals and requests.';
  end if;
  if target_client is null or not (public.portal_is_client_admin(target_client) or public.portal_can_brief(target_client)) then
    raise exception 'Item unavailable.';
  end if;
  perform portal_private.rate_limit('comment:' || (select auth.uid())::text, 60, interval '1 hour');
  insert into public.portal_comments(client_id, subject_type, subject_id, author_id, body)
    values (target_client, p_subject_type, p_subject_id, (select auth.uid()), trim(p_body))
    returning id into new_id;
  return new_id;
end;
$$;

-- Publishes a new version of the agreed definitions.
create function public.portal_publish_definitions(
  p_client_id uuid, p_icp text, p_lead text, p_qualified text, p_meeting text, p_opportunity text,
  p_agreed_on date, p_agreed_by_name text
) returns integer language plpgsql security definer set search_path = '' as $$
declare next_version integer;
begin
  if not public.portal_can_manage(p_client_id) then raise insufficient_privilege; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_client_id::text, 4));
  select coalesce(max(version), 0) + 1 into next_version from public.portal_definitions where client_id = p_client_id;
  insert into public.portal_definitions(client_id, version, icp, lead_definition, qualified_definition,
    meeting_definition, opportunity_definition, agreed_on, agreed_by_name)
  values (p_client_id, next_version, p_icp, p_lead, p_qualified, p_meeting, p_opportunity, p_agreed_on, p_agreed_by_name);
  return next_version;
end;
$$;

-- Imports Formspree submissions (from its CSV export). Re-importing skips rows already present.
create function public.portal_import_leads(p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare added integer;
begin
  if not public.portal_can_manage_leads() then raise insufficient_privilege; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'Import up to 500 leads at a time.';
  end if;
  insert into public.portal_leads(external_id, received_on, name, email, phone, company, website, sector, budget_band, problem, source)
  select nullif(trim(r->>'external_id'), ''),
         coalesce((r->>'received_on')::date, current_date),
         trim(r->>'name'), nullif(lower(trim(r->>'email')), ''), nullif(trim(r->>'phone'), ''),
         trim(r->>'company'), nullif(trim(r->>'website'), ''), nullif(trim(r->>'sector'), ''),
         nullif(r->>'budget_band', ''), nullif(trim(r->>'problem'), ''), 'formspree'
  from jsonb_array_elements(p_rows) r
  on conflict (external_id) do nothing;
  get diagnostics added = row_count;
  return added;
end;
$$;

-- Owner: change a client member's role.
create function public.portal_set_member_role(p_client_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.portal_can_manage(p_client_id) then raise insufficient_privilege; end if;
  if p_role not in ('admin', 'viewer') then raise exception 'Role must be admin or viewer.'; end if;
  update public.portal_memberships set role = p_role where client_id = p_client_id and user_id = p_user_id;
  if not found then raise exception 'Member unavailable.'; end if;
end;
$$;

-- Owner: make an existing account a strategist or SDR, or remove staff access (p_role null).
create function public.portal_set_staff(p_email text, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare account uuid;
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  select id into account from auth.users where lower(email) = lower(trim(p_email)) and deleted_at is null;
  if account is null then raise exception 'Invite the person first, then assign a staff role.'; end if;
  if exists (select 1 from portal_private.admins where user_id = account) then
    raise exception 'This account is already an owner.';
  end if;
  if p_role is null then
    delete from portal_private.staff where user_id = account;
  elsif p_role in ('strategist', 'sdr') then
    insert into portal_private.staff(user_id, role) values (account, p_role)
      on conflict (user_id) do update set role = excluded.role;
  else
    raise exception 'Role must be strategist or sdr.';
  end if;
  insert into portal_private.audit_log(actor, actor_role, table_name, operation, row_id, changed)
    values ((select auth.uid()), 'owner', 'staff', case when p_role is null then 'delete' else 'update' end, account::text, array[coalesce(p_role, 'removed')]);
end;
$$;

-- Owner: assign or unassign a staff member to a client workspace.
create function public.portal_assign_staff(p_email text, p_client_id uuid, p_assigned boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare account uuid;
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  select s.user_id into account from portal_private.staff s join auth.users u on u.id = s.user_id
    where lower(u.email) = lower(trim(p_email));
  if account is null then raise exception 'Assign a staff role first.'; end if;
  if p_assigned then
    insert into portal_private.staff_clients(user_id, client_id) values (account, p_client_id) on conflict do nothing;
  else
    delete from portal_private.staff_clients where user_id = account and client_id = p_client_id;
  end if;
  insert into portal_private.audit_log(actor, actor_role, table_name, operation, row_id, client_id, changed)
    values ((select auth.uid()), 'owner', 'staff_clients', case when p_assigned then 'insert' else 'delete' end, account::text, p_client_id, null);
end;
$$;

create function public.portal_list_staff()
returns table(user_id uuid, email text, role text, client_ids uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  return query
    select s.user_id, u.email::text, s.role,
      coalesce(array_agg(sc.client_id) filter (where sc.client_id is not null), '{}')
    from portal_private.staff s join auth.users u on u.id = s.user_id
    left join portal_private.staff_clients sc on sc.user_id = s.user_id
    group by s.user_id, u.email, s.role
    order by u.email;
end;
$$;

-- One call for the client Overview screen. Respects every access rule above.
create function public.portal_overview(p_client_id uuid, p_month date default null)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare month_start date := date_trunc('month', coalesce(p_month, current_date))::date;
begin
  if not public.portal_can_read(p_client_id) then raise exception 'Workspace unavailable.'; end if;
  return jsonb_build_object(
    'month', month_start,
    'metrics', (select to_jsonb(m) - 'client_id' from public.portal_monthly_metrics m
                where m.client_id = p_client_id and m.month = month_start),
    'pendingApprovals', (select count(*) from public.portal_approvals a where a.client_id = p_client_id and a.status = 'pending'),
    'openRequests', (select count(*) from public.portal_requests r where r.client_id = p_client_id and r.status in ('open', 'in_progress', 'waiting_on_client')),
    'onboardingDone', (select count(*) filter (where done) from public.portal_onboarding_items o where o.client_id = p_client_id),
    'onboardingTotal', (select count(*) from public.portal_onboarding_items o where o.client_id = p_client_id),
    'upcomingMeetings', (select coalesce(jsonb_agg(x order by x.scheduled_at), '[]') from (
        select id, account_name, contact_name, scheduled_at, status, client_owner from public.portal_meetings mt
        where mt.client_id = p_client_id and mt.scheduled_at >= now() - interval '1 day'
        order by mt.scheduled_at limit 5) x),
    'latestReport', (select to_jsonb(r) - 'client_id' from (
        select id, title, period_start, period_end, published_at from public.portal_reports rp
        where rp.client_id = p_client_id and rp.published order by rp.period_end desc limit 1) r)
  );
end;
$$;

revoke all on function public.portal_record_meeting_outcome(uuid, text, text), public.portal_set_onboarding_done(uuid, boolean),
  public.portal_seed_onboarding(uuid), public.portal_decide_approval(uuid, text, text),
  public.portal_create_request(uuid, text, text, text), public.portal_close_request(uuid),
  public.portal_add_comment(text, uuid, text),
  public.portal_publish_definitions(uuid, text, text, text, text, text, date, text),
  public.portal_import_leads(jsonb), public.portal_set_member_role(uuid, uuid, text),
  public.portal_set_staff(text, text), public.portal_assign_staff(text, uuid, boolean),
  public.portal_list_staff(), public.portal_overview(uuid, date) from public, anon;
grant execute on function public.portal_record_meeting_outcome(uuid, text, text), public.portal_set_onboarding_done(uuid, boolean),
  public.portal_seed_onboarding(uuid), public.portal_decide_approval(uuid, text, text),
  public.portal_create_request(uuid, text, text, text), public.portal_close_request(uuid),
  public.portal_add_comment(text, uuid, text),
  public.portal_publish_definitions(uuid, text, text, text, text, text, date, text),
  public.portal_import_leads(jsonb), public.portal_set_member_role(uuid, uuid, text),
  public.portal_set_staff(text, text), public.portal_assign_staff(text, uuid, boolean),
  public.portal_list_staff(), public.portal_overview(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Private file storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portal-files', 'portal-files', false, 26214400, array[
  'application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- A client may download a file only when it is attached to something they can see.
create function public.portal_can_read_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare folder text := split_part(p_name, '/', 1); cid uuid;
begin
  if folder = 'library' then return public.portal_is_staff(); end if;
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  cid := folder::uuid;
  if public.portal_can_brief(cid) then return true; end if;
  if not public.portal_is_member(cid) then return false; end if;
  return exists (select 1 from public.portal_documents d where d.client_id = cid and d.file_path = p_name and d.visible_to_client)
      or exists (select 1 from public.portal_reports r where r.client_id = cid and r.file_path = p_name and r.published)
      or exists (select 1 from public.portal_approvals a where a.client_id = cid and a.file_path = p_name);
end;
$$;

create function public.portal_can_write_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare folder text := split_part(p_name, '/', 1);
begin
  if p_name !~ '^[A-Za-z0-9-]+/[A-Za-z0-9][A-Za-z0-9._-]{0,179}$' then return false; end if;
  if folder = 'library' then return public.portal_can_manage_leads(); end if;
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  return public.portal_can_manage(folder::uuid);
end;
$$;
revoke all on function public.portal_can_read_file(text), public.portal_can_write_file(text) from public, anon;
grant execute on function public.portal_can_read_file(text), public.portal_can_write_file(text) to authenticated;

create policy "Portal files read" on storage.objects for select to authenticated
  using (bucket_id = 'portal-files' and (select public.portal_can_read_file(name)));
create policy "Portal files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'portal-files' and (select public.portal_can_write_file(name)));
create policy "Portal files replace" on storage.objects for update to authenticated
  using (bucket_id = 'portal-files' and (select public.portal_can_write_file(name)))
  with check (bucket_id = 'portal-files' and (select public.portal_can_write_file(name)));
create policy "Portal files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'portal-files' and (select public.portal_can_write_file(name)));

commit;
