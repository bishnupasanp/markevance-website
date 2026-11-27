-- Apply after schema.sql. Admin membership is provisioned by the project owner.
begin;

create schema if not exists portal_private;
revoke all on schema portal_private from public, anon, authenticated;
create table portal_private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table portal_private.admins enable row level security;
revoke all on portal_private.admins from public, anon, authenticated;

create function public.portal_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from portal_private.admins where user_id = (select auth.uid()));
$$;
revoke all on function public.portal_is_admin() from public, anon;
grant execute on function public.portal_is_admin() to authenticated;

alter policy "Read assigned clients" on public.portal_clients using ((select public.portal_is_admin()) or exists (
  select 1 from public.portal_memberships m where m.client_id=portal_clients.id and m.user_id=(select auth.uid())
));
alter policy "Read own memberships" on public.portal_memberships using ((select public.portal_is_admin()) or user_id=(select auth.uid()));
alter policy "Read assigned reporting" on public.portal_snapshots using ((select public.portal_is_admin()) or exists (
  select 1 from public.portal_memberships m where m.client_id=portal_snapshots.client_id and m.user_id=(select auth.uid())
));
create policy "Admin client creation" on public.portal_clients for insert to authenticated with check ((select public.portal_is_admin()));
create policy "Admin client editing" on public.portal_clients for update to authenticated using ((select public.portal_is_admin())) with check ((select public.portal_is_admin()));
grant insert, update on public.portal_clients to authenticated;
-- Membership changes go through validated functions. Deletion is deliberately a separate operation.

create table public.portal_tasks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  category text not null check (length(trim(category)) between 1 and 60),
  status text not null check (status in ('planned', 'active', 'complete')),
  due_date date not null,
  updated_at timestamptz not null default now()
);
create index portal_tasks_client_id_idx on public.portal_tasks(client_id);

-- Preserve the latest work plan from portals created before separate work items.
insert into public.portal_tasks(client_id,title,category,status,due_date)
select recent.client_id,task->>'title',task->>'category',task->>'status',(task->>'dueDate')::date
from (
  select distinct on(client_id) client_id,snapshot from public.portal_snapshots
  order by client_id,updated_at desc,period_days desc
) recent cross join lateral jsonb_array_elements(case when jsonb_typeof(recent.snapshot->'tasks')='array' then recent.snapshot->'tasks' else '[]'::jsonb end) task
where length(trim(task->>'title')) between 1 and 160
  and length(trim(task->>'category')) between 1 and 60
  and task->>'status' in ('planned','active','complete')
  and pg_input_is_valid(task->>'dueDate','date');

create table public.portal_connections (
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  provider text not null check (provider in ('ga4', 'search_console')),
  property_id text not null check (length(property_id) between 1 and 255),
  status text not null default 'pending' check (status in ('pending', 'syncing', 'connected', 'error')),
  last_synced_at timestamptz,
  last_error text check (length(last_error) <= 240),
  sync_token uuid,
  sync_started_at timestamptz,
  last_attempted_at timestamptz,
  revision integer not null default 1,
  primary key(client_id, provider)
);

create table public.portal_invitations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  email text not null check (length(email) between 3 and 254),
  requested_by uuid not null references auth.users(id),
  status text not null default 'sending' check (status in ('sending', 'sent', 'assigned', 'failed')),
  message text,
  updated_at timestamptz not null default now(),
  unique(client_id, email)
);
create index portal_invitations_requested_by_idx on public.portal_invitations(requested_by);

alter table public.portal_tasks enable row level security;
alter table public.portal_connections enable row level security;
alter table public.portal_invitations enable row level security;
revoke all on public.portal_tasks, public.portal_connections, public.portal_invitations from public, anon, authenticated;
grant select, insert, update, delete on public.portal_tasks to authenticated;
grant select(client_id,provider,property_id,status,last_synced_at,last_error,revision) on public.portal_connections to authenticated;
grant select on public.portal_invitations to authenticated;
grant all on public.portal_tasks, public.portal_connections, public.portal_invitations to service_role;

create policy "Admin task creation" on public.portal_tasks for insert to authenticated with check ((select public.portal_is_admin()));
create policy "Admin task editing" on public.portal_tasks for update to authenticated using ((select public.portal_is_admin())) with check ((select public.portal_is_admin()));
create policy "Admin task removal" on public.portal_tasks for delete to authenticated using ((select public.portal_is_admin()));
create policy "Client task reading" on public.portal_tasks for select to authenticated using ((select public.portal_is_admin()) or
  exists (select 1 from public.portal_memberships m where m.client_id=portal_tasks.client_id and m.user_id=(select auth.uid()))
);
create policy "Client connection reading" on public.portal_connections for select to authenticated using ((select public.portal_is_admin()) or
  exists (select 1 from public.portal_memberships m where m.client_id=portal_connections.client_id and m.user_id=(select auth.uid()))
);
create policy "Admin invitation reading" on public.portal_invitations
for select to authenticated using ((select public.portal_is_admin()));

create function portal_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end;
$$;
revoke all on function portal_private.touch_updated_at() from public, anon, authenticated;
create trigger portal_tasks_updated before update on public.portal_tasks for each row execute function portal_private.touch_updated_at();
create trigger portal_reports_updated before update on public.portal_snapshots for each row execute function portal_private.touch_updated_at();

create function public.portal_save_connection(p_client_id uuid, p_provider text, p_property_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  if p_provider = 'ga4' then
    if p_property_id !~ '^[0-9]{1,20}$' then raise exception 'Use the numeric GA4 property ID.'; end if;
  elsif p_provider = 'search_console' then
    if p_property_id !~ '^(sc-domain:[a-zA-Z0-9.-]+|https://[a-zA-Z0-9.-]+(/[^[:space:]]*)?)$' then
      raise exception 'Use the Search Console property address.';
    end if;
  else raise exception 'Unknown reporting source.';
  end if;
  insert into public.portal_connections(client_id, provider, property_id)
  values (p_client_id, p_provider, p_property_id)
  on conflict(client_id, provider) do update set property_id=excluded.property_id,
    status='pending', last_synced_at=null, last_error=null, sync_token=null, sync_started_at=null,
    revision=portal_connections.revision+1;
end;
$$;
revoke all on function public.portal_save_connection(uuid,text,text) from public, anon;
grant execute on function public.portal_save_connection(uuid,text,text) to authenticated;

create function public.portal_list_members() returns table(client_id uuid, user_id uuid, email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  return query select m.client_id,m.user_id,a.email::text from public.portal_memberships m join auth.users a on a.id=m.user_id;
end;
$$;
create function public.portal_remove_member(p_client_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  delete from public.portal_memberships where client_id=p_client_id and user_id=p_user_id;
end;
$$;
revoke all on function public.portal_list_members(), public.portal_remove_member(uuid,uuid) from public, anon;
grant execute on function public.portal_list_members(), public.portal_remove_member(uuid,uuid) to authenticated;

-- Only trusted server code may look up Auth accounts or send invitations.
create function public.portal_prepare_invitation(p_actor uuid, p_client_id uuid, p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid;
  request_id uuid;
  latest public.portal_invitations;
begin
  if not exists(select 1 from portal_private.admins where user_id=p_actor) then raise insufficient_privilege; end if;
  p_email := lower(trim(p_email));
  if length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email address.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_actor::text,0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_client_id::text||p_email,1));
  if not exists(select 1 from public.portal_clients where id=p_client_id) then raise exception 'Workspace unavailable.'; end if;
  select id into account_id from auth.users where lower(email)=p_email and deleted_at is null;
  if account_id is not null then
    insert into public.portal_memberships(user_id,client_id) values(account_id,p_client_id) on conflict do nothing;
    insert into public.portal_invitations(client_id,email,requested_by,status,message)
      values(p_client_id,p_email,p_actor,'assigned','Existing account assigned. Use sign-in or password recovery.')
      on conflict(client_id,email) do update set status='assigned',message=excluded.message,updated_at=now();
    return jsonb_build_object('assigned',true);
  end if;
  select * into latest from public.portal_invitations where client_id=p_client_id and email=p_email;
  if latest.updated_at>now()-interval '2 minutes' then raise exception 'Please wait two minutes before retrying this invitation.'; end if;
  if (select count(*) from public.portal_invitations where requested_by=p_actor and updated_at>now()-interval '1 hour')>=10 then
    raise exception 'Invitation limit reached. Try again later.';
  end if;
  insert into public.portal_invitations(client_id,email,requested_by) values(p_client_id,p_email,p_actor)
  on conflict(client_id,email) do update set requested_by=p_actor,status='sending',message=null,updated_at=now()
  returning id into request_id;
  return jsonb_build_object('assigned',false,'request_id',request_id);
end;
$$;

create function public.portal_finish_invitation(p_request_id uuid, p_user_id uuid, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare invitation public.portal_invitations;
begin
  select * into strict invitation from public.portal_invitations where id=p_request_id for update;
  if p_user_id is not null then
    if not exists(select 1 from auth.users where id=p_user_id and lower(email)=invitation.email) then
      raise exception 'Invitation account mismatch.';
    end if;
    insert into public.portal_memberships(user_id,client_id) values(p_user_id,invitation.client_id) on conflict do nothing;
  end if;
  update public.portal_invitations set status=case when p_user_id is null then 'failed' else 'sent' end,
    message=left(p_message,240),updated_at=now() where id=p_request_id;
end;
$$;
revoke all on function public.portal_prepare_invitation(uuid,uuid,text), public.portal_finish_invitation(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.portal_prepare_invitation(uuid,uuid,text), public.portal_finish_invitation(uuid,uuid,text) to service_role;

-- A lease prevents concurrent syncs from publishing stale source results.
create function public.portal_claim_sync(p_client_id uuid, p_provider text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare connection public.portal_connections;
begin
  update public.portal_connections set status='syncing',sync_token=gen_random_uuid(),sync_started_at=now(),last_attempted_at=now(),last_error=null
  where client_id=p_client_id and provider=p_provider
    and (sync_started_at is null or sync_started_at<now()-interval '5 minutes')
  returning * into connection;
  if connection.client_id is null then raise exception 'Source unavailable or sync already running.'; end if;
  return to_jsonb(connection);
end;
$$;

-- Merge only this provider's measurements. Independent task edits remain intact.
create function public.portal_publish_sync(p_client_id uuid, p_provider text, p_token uuid, p_reports jsonb, p_error text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare connection public.portal_connections; report jsonb; old_snapshot jsonb; merged jsonb;
begin
  select * into connection from public.portal_connections where client_id=p_client_id and provider=p_provider for update;
  if connection.sync_token is distinct from p_token then return false; end if;
  if p_error is not null then
    update public.portal_connections set status='error',last_error=left(p_error,240),sync_token=null,sync_started_at=null
    where client_id=p_client_id and provider=p_provider;
    return true;
  end if;
  -- Lock per client across providers so parallel Google syncs cannot overwrite each other.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_client_id::text,2));
  for report in select value from jsonb_array_elements(p_reports) loop
    select snapshot into old_snapshot from public.portal_snapshots where client_id=p_client_id and period_days=(report->>'periodDays')::int for update;
    if old_snapshot->>'periodEnd' > report->>'periodEnd' then raise exception 'Reporting dates advanced. Retry the sync.'; end if;
    if old_snapshot->>'periodEnd' is distinct from report->>'periodEnd' then old_snapshot := null; end if;
    merged := '{"daily":[],"channels":[],"tasks":[],"trafficAvailable":false}'::jsonb || coalesce(old_snapshot,'{}'::jsonb) || report;
    if old_snapshot->>'periodEnd' = report->>'periodEnd' then
      merged := merged || jsonb_build_object('metrics',
        coalesce((select jsonb_agg(m) from jsonb_array_elements(old_snapshot->'metrics') m
          where m->>'key' not in (select n->>'key' from jsonb_array_elements(report->'metrics') n)), '[]'::jsonb)
        || (report->'metrics'));
    end if;
    -- Search-only reporting keeps visits unavailable rather than fabricating a traffic history.
    insert into public.portal_snapshots(client_id,period_days,snapshot,updated_at)
    values(p_client_id,(report->>'periodDays')::int,merged,now())
    on conflict(client_id,period_days) do update set snapshot=excluded.snapshot,updated_at=excluded.updated_at;
  end loop;
  update public.portal_connections set status='connected',last_synced_at=now(),last_error=null,sync_token=null,sync_started_at=null
  where client_id=p_client_id and provider=p_provider;
  return true;
end;
$$;
revoke all on function public.portal_claim_sync(uuid,text), public.portal_publish_sync(uuid,text,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.portal_claim_sync(uuid,text), public.portal_publish_sync(uuid,text,uuid,jsonb,text) to service_role;

create function public.portal_import_report(p_client_id uuid, p_snapshot jsonb, p_expected_updated_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare current_updated_at timestamptz; period integer;
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  period := (p_snapshot->>'periodDays')::integer;
  if period not in (7,28,90) then raise exception 'Unsupported reporting period.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_client_id::text,2));
  select updated_at into current_updated_at from public.portal_snapshots where client_id=p_client_id and period_days=period for update;
  if current_updated_at is distinct from p_expected_updated_at then raise exception 'Reporting changed. Refresh before publishing.'; end if;
  insert into public.portal_snapshots(client_id,period_days,snapshot) values(p_client_id,period,p_snapshot||'{"tasks":[]}'::jsonb)
  on conflict(client_id,period_days) do update set snapshot=excluded.snapshot;
end;
$$;
revoke all on function public.portal_import_report(uuid,jsonb,timestamptz) from public, anon;
grant execute on function public.portal_import_report(uuid,jsonb,timestamptz) to authenticated;
commit;
