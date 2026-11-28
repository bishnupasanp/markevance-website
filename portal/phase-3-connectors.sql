-- Portal phase 3: data connectors. Apply once, after phase-1-2.sql.
--
-- What it adds
--   * portal_integrations: one row per client and provider (Meta Ads, Google
--     Ads, HubSpot, Brevo) with account reference, status and last sync.
--   * Credentials in Supabase Vault (encrypted at rest). Browsers can never
--     read them; only the owner can set them, and only the sync service
--     (service_role) can read them back.
--   * Synced data: daily ad results, email campaign results and CRM deals.
--     Clients read their own rows; only the sync service writes.
--   * portal_channel_summary(): one call that returns everything the portal
--     summary screen needs for a date range.
--
-- Agency-wide credentials (Meta system-user token, Google Ads developer token
-- and OAuth client) live in Edge Function secrets, not here. Per-client
-- secrets (HubSpot private app token, Brevo API key) live in Vault.
begin;

do $$
begin
  if to_regclass('public.portal_integrations') is not null then
    raise exception 'phase-3-connectors.sql has already been applied.';
  end if;
  if to_regclass('public.portal_meetings') is null then
    raise exception 'Apply phase-1-2.sql first.';
  end if;
end;
$$;

create table public.portal_integrations (
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  provider text not null check (provider in ('meta_ads', 'google_ads', 'hubspot', 'brevo')),
  account_ref text not null check (length(account_ref) between 1 and 120),
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object' and length(settings::text) <= 2000),
  status text not null default 'pending' check (status in ('pending', 'syncing', 'connected', 'error', 'paused')),
  last_synced_at timestamptz,
  last_attempted_at timestamptz,
  last_error text check (length(last_error) <= 240),
  sync_token uuid,
  sync_started_at timestamptz,
  secret_id uuid,
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (client_id, provider)
);

create table public.portal_ad_daily (
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  provider text not null check (provider in ('meta_ads', 'google_ads')),
  day date not null,
  campaign_id text not null check (length(campaign_id) between 1 and 64),
  campaign_name text not null check (length(campaign_name) <= 255),
  spend numeric(14, 2) not null default 0 check (spend >= 0),
  impressions bigint not null default 0 check (impressions >= 0),
  clicks bigint not null default 0 check (clicks >= 0),
  leads integer not null default 0 check (leads >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  primary key (client_id, provider, day, campaign_id)
);
create index portal_ad_daily_client_day_idx on public.portal_ad_daily(client_id, day);

create table public.portal_email_campaigns (
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  provider text not null check (provider = 'brevo'),
  campaign_id text not null check (length(campaign_id) between 1 and 64),
  name text not null check (length(name) <= 255),
  sent_at timestamptz,
  sent integer not null default 0 check (sent >= 0),
  delivered integer not null default 0 check (delivered >= 0),
  unique_opens integer not null default 0 check (unique_opens >= 0),
  unique_clicks integer not null default 0 check (unique_clicks >= 0),
  unsubscribes integer not null default 0 check (unsubscribes >= 0),
  hard_bounces integer not null default 0 check (hard_bounces >= 0),
  complaints integer not null default 0 check (complaints >= 0),
  primary key (client_id, provider, campaign_id)
);
create index portal_email_campaigns_client_idx on public.portal_email_campaigns(client_id, sent_at desc);

create table public.portal_crm_deals (
  client_id uuid not null references public.portal_clients(id) on delete cascade,
  provider text not null check (provider = 'hubspot'),
  deal_id text not null check (length(deal_id) between 1 and 64),
  name text not null check (length(name) <= 255),
  stage_id text not null check (length(stage_id) <= 120),
  stage_label text not null check (length(stage_label) <= 120),
  stage_order integer not null default 0,
  is_closed boolean not null default false,
  is_won boolean not null default false,
  amount numeric(16, 2) check (amount >= 0),
  currency text check (currency ~ '^[A-Z]{3}$'),
  close_date date,
  created_on date,
  primary key (client_id, provider, deal_id)
);
create index portal_crm_deals_client_idx on public.portal_crm_deals(client_id, stage_order);

-- Privileges: browsers read (subject to RLS); only the sync service writes.
do $$
declare t text;
begin
  foreach t in array array['portal_integrations', 'portal_ad_daily', 'portal_email_campaigns', 'portal_crm_deals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "Workspace reads" on public.%I for select to authenticated using ((select public.portal_can_read(client_id)))', t);
  end loop;
end;
$$;
grant select on public.portal_ad_daily, public.portal_email_campaigns, public.portal_crm_deals to authenticated;
-- The secret reference and sync lease stay hidden from browsers.
grant select (client_id, provider, account_ref, settings, status, last_synced_at, last_attempted_at, last_error, revision, updated_at)
  on public.portal_integrations to authenticated;

create trigger portal_integrations_audit after insert or update or delete on public.portal_integrations
  for each row execute function portal_private.audit();

-- ---------------------------------------------------------------------------
-- Owner: connect, change or pause an integration
-- ---------------------------------------------------------------------------

-- p_secret: HubSpot private app token or Brevo API key. Pass null to keep the
-- stored secret (for example when only changing settings). Meta and Google
-- Ads use agency-wide credentials, so they take no secret here.
create function public.portal_save_integration(
  p_client_id uuid, p_provider text, p_account_ref text, p_settings jsonb default '{}', p_secret text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare existing public.portal_integrations; new_secret uuid; ref text := trim(p_account_ref);
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  if not exists (select 1 from public.portal_clients where id = p_client_id) then raise exception 'Workspace unavailable.'; end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then raise exception 'Settings must be an object.'; end if;
  if p_provider = 'meta_ads' then
    if ref !~ '^act_[0-9]{5,20}$' then raise exception 'Use the Meta ad account ID, for example act_1234567890.'; end if;
  elsif p_provider = 'google_ads' then
    ref := replace(ref, '-', '');
    if ref !~ '^[0-9]{10}$' then raise exception 'Use the 10-digit Google Ads customer ID.'; end if;
  elsif p_provider = 'hubspot' then
    if ref !~ '^[0-9]{3,20}$' then raise exception 'Use the HubSpot account (portal) ID.'; end if;
    if p_settings ? 'pipeline_id' and (p_settings->>'pipeline_id') !~ '^[A-Za-z0-9_-]{1,64}$' then
      raise exception 'Use the HubSpot pipeline ID from your pipeline settings.';
    end if;
  elsif p_provider = 'brevo' then
    if ref !~ '^[A-Za-z0-9 ._@-]{1,80}$' then raise exception 'Use a short label for the Brevo account.'; end if;
  else
    raise exception 'Unknown provider.';
  end if;
  if p_secret is not null and (length(p_secret) < 20 or length(p_secret) > 400 or p_secret ~ '\s') then
    raise exception 'That credential does not look valid.';
  end if;
  select * into existing from public.portal_integrations where client_id = p_client_id and provider = p_provider for update;
  if p_provider in ('hubspot', 'brevo') and p_secret is null and existing.secret_id is null then
    raise exception 'Paste the access token or API key for this account.';
  end if;
  new_secret := existing.secret_id;
  if p_secret is not null then
    if new_secret is null then
      new_secret := vault.create_secret(p_secret, format('portal_%s_%s', p_provider, p_client_id), 'Markevance portal connector credential');
    else
      perform vault.update_secret(new_secret, p_secret);
    end if;
  end if;
  insert into public.portal_integrations(client_id, provider, account_ref, settings, secret_id)
  values (p_client_id, p_provider, ref, p_settings, new_secret)
  on conflict (client_id, provider) do update set account_ref = excluded.account_ref, settings = excluded.settings,
    secret_id = excluded.secret_id, status = 'pending', last_error = null, sync_token = null, sync_started_at = null,
    revision = portal_integrations.revision + 1, updated_at = now();
end;
$$;

create function public.portal_pause_integration(p_client_id uuid, p_provider text, p_paused boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  update public.portal_integrations
    set status = case when p_paused then 'paused' else 'pending' end, sync_token = null, sync_started_at = null, updated_at = now()
    where client_id = p_client_id and provider = p_provider;
  if not found then raise exception 'Integration unavailable.'; end if;
end;
$$;

-- Removes the connection, its stored credential and all data synced from it.
create function public.portal_remove_integration(p_client_id uuid, p_provider text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_secret_id uuid;
begin
  if not public.portal_is_admin() then raise insufficient_privilege; end if;
  delete from public.portal_integrations where client_id = p_client_id and provider = p_provider returning secret_id into v_secret_id;
  if v_secret_id is not null then delete from vault.secrets where id = v_secret_id; end if;
  delete from public.portal_ad_daily where client_id = p_client_id and provider = p_provider;
  delete from public.portal_email_campaigns where client_id = p_client_id and provider = p_provider;
  delete from public.portal_crm_deals where client_id = p_client_id and provider = p_provider;
end;
$$;

revoke all on function public.portal_save_integration(uuid, text, text, jsonb, text), public.portal_pause_integration(uuid, text, boolean),
  public.portal_remove_integration(uuid, text) from public, anon;
grant execute on function public.portal_save_integration(uuid, text, text, jsonb, text), public.portal_pause_integration(uuid, text, boolean),
  public.portal_remove_integration(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Sync service (service_role only): claim, read credential, publish
-- ---------------------------------------------------------------------------

-- Picks integrations that are due (never synced, or last attempt over 20 hours ago).
create function public.portal_due_integrations(p_limit integer default 4)
returns table(client_id uuid, provider text)
language sql stable security definer set search_path = '' as $$
  select i.client_id, i.provider from public.portal_integrations i
  where i.status <> 'paused'
    and (i.sync_started_at is null or i.sync_started_at < now() - interval '10 minutes')
    and (i.last_attempted_at is null or i.last_attempted_at < now() - interval '20 hours')
  order by i.last_attempted_at nulls first
  limit least(greatest(coalesce(p_limit, 4), 1), 20);
$$;

-- Leases one integration and returns what the sync needs, including the secret.
create function public.portal_claim_integration(p_client_id uuid, p_provider text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.portal_integrations; v_secret text;
begin
  update public.portal_integrations
    set status = 'syncing', sync_token = gen_random_uuid(), sync_started_at = now(), last_attempted_at = now(), last_error = null
    where client_id = p_client_id and provider = p_provider and status <> 'paused'
      and (sync_started_at is null or sync_started_at < now() - interval '10 minutes')
    returning * into i;
  if i.client_id is null then raise exception 'Integration unavailable or already syncing.'; end if;
  if i.secret_id is not null then
    select d.decrypted_secret into v_secret from vault.decrypted_secrets d where d.id = i.secret_id;
  end if;
  return jsonb_build_object('client_id', i.client_id, 'provider', i.provider, 'account_ref', i.account_ref,
    'settings', i.settings, 'token', i.sync_token, 'secret', v_secret);
end;
$$;

-- Replaces the synced window atomically. Rows are validated by the table checks;
-- a rejected payload leaves the previous data in place and records the error.
create function public.portal_publish_integration(
  p_client_id uuid, p_provider text, p_token uuid, p_payload jsonb, p_error text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare i public.portal_integrations; window_start date; window_end date;
begin
  select * into i from public.portal_integrations where client_id = p_client_id and provider = p_provider for update;
  if i.sync_token is distinct from p_token then return false; end if;
  if p_error is not null then
    update public.portal_integrations set status = 'error', last_error = left(p_error, 240), sync_token = null, sync_started_at = null
      where client_id = p_client_id and provider = p_provider;
    return true;
  end if;
  if jsonb_typeof(p_payload) <> 'object' or length(p_payload::text) > 5000000 then raise exception 'Invalid sync payload.'; end if;
  if p_provider in ('meta_ads', 'google_ads') then
    window_start := (p_payload->>'from')::date;
    window_end := (p_payload->>'to')::date;
    if window_start is null or window_end is null or window_end < window_start or window_end - window_start > 120 then
      raise exception 'Invalid sync window.';
    end if;
    delete from public.portal_ad_daily where client_id = p_client_id and provider = p_provider and day between window_start and window_end;
    insert into public.portal_ad_daily(client_id, provider, day, campaign_id, campaign_name, spend, impressions, clicks, leads, currency)
    select p_client_id, p_provider, r.day, r.campaign_id, left(r.campaign_name, 255), r.spend, r.impressions, r.clicks, r.leads, r.currency
    from jsonb_to_recordset(p_payload->'rows') as r(day date, campaign_id text, campaign_name text, spend numeric, impressions bigint, clicks bigint, leads integer, currency text)
    where r.day between window_start and window_end;
  elsif p_provider = 'brevo' then
    delete from public.portal_email_campaigns where client_id = p_client_id and provider = p_provider;
    insert into public.portal_email_campaigns(client_id, provider, campaign_id, name, sent_at, sent, delivered, unique_opens, unique_clicks, unsubscribes, hard_bounces, complaints)
    select p_client_id, p_provider, r.campaign_id, left(r.name, 255), r.sent_at, r.sent, r.delivered, r.unique_opens, r.unique_clicks, r.unsubscribes, r.hard_bounces, r.complaints
    from jsonb_to_recordset(p_payload->'rows') as r(campaign_id text, name text, sent_at timestamptz, sent integer, delivered integer, unique_opens integer, unique_clicks integer, unsubscribes integer, hard_bounces integer, complaints integer);
  elsif p_provider = 'hubspot' then
    delete from public.portal_crm_deals where client_id = p_client_id and provider = p_provider;
    insert into public.portal_crm_deals(client_id, provider, deal_id, name, stage_id, stage_label, stage_order, is_closed, is_won, amount, currency, close_date, created_on)
    select p_client_id, p_provider, r.deal_id, left(r.name, 255), r.stage_id, left(r.stage_label, 120), r.stage_order, r.is_closed, r.is_won, r.amount, r.currency, r.close_date, r.created_on
    from jsonb_to_recordset(p_payload->'rows') as r(deal_id text, name text, stage_id text, stage_label text, stage_order integer, is_closed boolean, is_won boolean, amount numeric, currency text, close_date date, created_on date);
  end if;
  update public.portal_integrations set status = 'connected', last_synced_at = now(), last_error = null, sync_token = null, sync_started_at = null
    where client_id = p_client_id and provider = p_provider;
  return true;
end;
$$;

revoke all on function public.portal_due_integrations(integer), public.portal_claim_integration(uuid, text),
  public.portal_publish_integration(uuid, text, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.portal_due_integrations(integer), public.portal_claim_integration(uuid, text),
  public.portal_publish_integration(uuid, text, uuid, jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- Summary for the portal screens (runs with the caller's own access)
-- ---------------------------------------------------------------------------

create function public.portal_channel_summary(p_client_id uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.portal_can_read(p_client_id) then raise exception 'Workspace unavailable.'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception 'Choose a range of up to 400 days.'; end if;
  return jsonb_build_object(
    'from', p_from, 'to', p_to,
    'ads', (select coalesce(jsonb_agg(x order by x.provider), '[]') from (
        select provider, min(currency) as currency, sum(spend) as spend, sum(impressions) as impressions,
          sum(clicks) as clicks, sum(leads) as leads
        from public.portal_ad_daily where client_id = p_client_id and day between p_from and p_to group by provider) x),
    'adDaily', (select coalesce(jsonb_agg(x order by x.day, x.provider), '[]') from (
        select day, provider, sum(spend) as spend, sum(leads) as leads
        from public.portal_ad_daily where client_id = p_client_id and day between p_from and p_to group by day, provider) x),
    'campaigns', (select coalesce(jsonb_agg(x order by x.spend desc), '[]') from (
        select provider, campaign_id, max(campaign_name) as name, sum(spend) as spend, sum(impressions) as impressions,
          sum(clicks) as clicks, sum(leads) as leads
        from public.portal_ad_daily where client_id = p_client_id and day between p_from and p_to
        group by provider, campaign_id order by sum(spend) desc limit 50) x),
    'email', (select coalesce(jsonb_agg(x order by x.sent_at desc), '[]') from (
        select campaign_id, name, sent_at, sent, delivered, unique_opens, unique_clicks, unsubscribes
        from public.portal_email_campaigns where client_id = p_client_id and sent_at::date between p_from and p_to
        order by sent_at desc limit 50) x),
    'pipeline', (select coalesce(jsonb_agg(x order by x.stage_order), '[]') from (
        select stage_id, max(stage_label) as label, min(stage_order) as stage_order, bool_and(is_closed) as closed,
          bool_and(is_won) as won, count(*) as deals, coalesce(sum(amount), 0) as amount
        from public.portal_crm_deals where client_id = p_client_id
          and (not is_closed or close_date between p_from and p_to)
        group by stage_id) x),
    'sources', (select coalesce(jsonb_agg(x order by x.provider), '[]') from (
        select provider, status, last_synced_at from public.portal_integrations where client_id = p_client_id) x)
  );
end;
$$;
revoke all on function public.portal_channel_summary(uuid, date, date) from public, anon;
grant execute on function public.portal_channel_summary(uuid, date, date) to authenticated;

commit;
