-- Access tests for portal/phase-3-connectors.sql. Rolls back.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.example'),
  ('00000000-0000-0000-0000-0000000000b1', 'clienta@test.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'clientb@test.example'),
  ('00000000-0000-0000-0000-0000000000d1', 'outsider@test.example');
insert into portal_private.admins(user_id) values ('00000000-0000-0000-0000-0000000000a1');
insert into public.portal_clients(id, name, website) values
  ('11111111-1111-1111-1111-111111111111', 'Client A', 'https://a.example'),
  ('22222222-2222-2222-2222-222222222222', 'Client B', 'https://b.example');
insert into public.portal_memberships(user_id, client_id, role) values
  ('00000000-0000-0000-0000-0000000000b1', '11111111-1111-1111-1111-111111111111', 'admin'),
  ('00000000-0000-0000-0000-0000000000c1', '22222222-2222-2222-2222-222222222222', 'admin');

create function pg_temp.act(p_user text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true); end;
$$;
create function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FAIL (expected an error): %', p_label;
exception when others then
  if sqlerrm like 'FAIL (expected an error)%' then raise; end if;
end;
$$;
create function pg_temp.expect(p_ok boolean, p_label text) returns void language plpgsql as $$
begin if not coalesce(p_ok, false) then raise exception 'FAIL: %', p_label; end if; end;
$$;
grant execute on all functions in schema pg_temp to public;

-- Owner connects integrations -------------------------------------------------
set local role authenticated;
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$select public.portal_save_integration('11111111-1111-1111-1111-111111111111', 'meta_ads', '12345')$$, 'meta ref must be act_ id');
select public.portal_save_integration('11111111-1111-1111-1111-111111111111', 'meta_ads', 'act_1234567890');
select public.portal_save_integration('11111111-1111-1111-1111-111111111111', 'google_ads', '123-456-7890');
select pg_temp.expect_error($$select public.portal_save_integration('11111111-1111-1111-1111-111111111111', 'hubspot', '1234567')$$, 'hubspot needs a token');
select pg_temp.expect_error($$select public.portal_save_integration('11111111-1111-1111-1111-111111111111', 'hubspot', '1234567', '{"pipeline_id":"bad id!"}', 'pat-na1-0123456789abcdef0123')$$, 'pipeline id validated');
select public.portal_save_integration('11111111-1111-1111-1111-111111111111', 'hubspot', '1234567', '{"pipeline_id":"default"}', 'pat-na1-0123456789abcdef0123');
select public.portal_save_integration('22222222-2222-2222-2222-222222222222', 'brevo', 'Client B main', '{}', 'xkeysib-0123456789abcdef0123456789');
select pg_temp.expect((select account_ref = '1234567890' from public.portal_integrations where provider = 'google_ads'), 'google id normalised');
select pg_temp.expect_error($$select secret_id from public.portal_integrations$$, 'secret reference hidden from browsers');
select pg_temp.expect_error($$select * from vault.decrypted_secrets$$, 'vault closed to browsers');
select pg_temp.expect_error($$select public.portal_claim_integration('11111111-1111-1111-1111-111111111111', 'hubspot')$$, 'browser cannot claim a sync (and read a secret)');

-- Clients ---------------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect((select count(*) = 3 from public.portal_integrations), 'client A sees its own connection status');
select pg_temp.expect_error($$select public.portal_save_integration('11111111-1111-1111-1111-111111111111', 'meta_ads', 'act_999999999')$$, 'client cannot change connections');
select pg_temp.expect_error($$insert into public.portal_ad_daily(client_id, provider, day, campaign_id, campaign_name, currency) values ('11111111-1111-1111-1111-111111111111', 'meta_ads', '2026-11-01', '1', 'x', 'NPR')$$, 'client cannot write synced data');
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect((select count(*) = 1 from public.portal_integrations), 'client B sees only its own');

-- Sync service ------------------------------------------------------------------
reset role;
set local role service_role;
select pg_temp.expect((select count(*) = 4 from public.portal_due_integrations(10)), 'four integrations due');
create temporary table claim on commit drop as
  select public.portal_claim_integration('11111111-1111-1111-1111-111111111111', 'hubspot') as c;
select pg_temp.expect((select c->>'secret' = 'pat-na1-0123456789abcdef0123' from claim), 'sync service reads the credential');
select pg_temp.expect_error($$select public.portal_claim_integration('11111111-1111-1111-1111-111111111111', 'hubspot')$$, 'no double claim');
select pg_temp.expect(public.portal_publish_integration('11111111-1111-1111-1111-111111111111', 'hubspot', (select (c->>'token')::uuid from claim),
  '{"rows":[{"deal_id":"9","name":"Example Traders","stage_id":"s1","stage_label":"Meeting booked","stage_order":1,"is_closed":false,"is_won":false,"amount":350000,"currency":"NPR","close_date":null,"created_on":"2026-11-20"},
            {"deal_id":"10","name":"Placeholder Labs","stage_id":"won","stage_label":"Closed won","stage_order":5,"is_closed":true,"is_won":true,"amount":300000,"currency":"NPR","close_date":"2026-11-21","created_on":"2026-10-01"}]}', null), 'publish deals');
select pg_temp.expect(not public.portal_publish_integration('11111111-1111-1111-1111-111111111111', 'hubspot', gen_random_uuid(), '{"rows":[]}', null), 'stale token ignored');
truncate pg_temp.claim;
insert into claim select public.portal_claim_integration('11111111-1111-1111-1111-111111111111', 'meta_ads');
select pg_temp.expect((select c->>'secret' is null from claim), 'meta uses agency credentials');
select public.portal_publish_integration('11111111-1111-1111-1111-111111111111', 'meta_ads', (select (c->>'token')::uuid from claim),
  '{"from":"2026-11-01","to":"2026-11-30","rows":[
    {"day":"2026-11-02","campaign_id":"c1","campaign_name":"Lead form","spend":4000,"impressions":12000,"clicks":180,"leads":2,"currency":"NPR"},
    {"day":"2026-11-03","campaign_id":"c1","campaign_name":"Lead form","spend":5000,"impressions":15000,"clicks":210,"leads":3,"currency":"NPR"},
    {"day":"2026-12-09","campaign_id":"c1","campaign_name":"Outside window","spend":1,"impressions":1,"clicks":1,"leads":1,"currency":"NPR"}]}', null);
select pg_temp.expect((select count(*) = 2 from public.portal_ad_daily), 'rows outside the window are dropped');
-- A bad payload fails as a whole and keeps the previous data.
truncate pg_temp.claim;
update public.portal_integrations set sync_started_at = now() - interval '1 hour' where provider = 'meta_ads';
insert into claim select public.portal_claim_integration('11111111-1111-1111-1111-111111111111', 'meta_ads');
select pg_temp.expect_error($$select public.portal_publish_integration('11111111-1111-1111-1111-111111111111', 'meta_ads', (select (c->>'token')::uuid from pg_temp.claim),
  '{"from":"2026-11-01","to":"2026-11-30","rows":[{"day":"2026-11-02","campaign_id":"c1","campaign_name":"x","spend":-5,"impressions":0,"clicks":0,"leads":0,"currency":"NPR"}]}', null)$$, 'negative spend rejected');
select pg_temp.expect((select count(*) = 2 from public.portal_ad_daily), 'previous data kept after a rejected payload');
select public.portal_publish_integration('11111111-1111-1111-1111-111111111111', 'meta_ads', (select (c->>'token')::uuid from claim), null, 'Meta: token expired');
select pg_temp.expect((select status = 'error' and last_error = 'Meta: token expired' from public.portal_integrations where provider = 'meta_ads'), 'error recorded');

-- Reading the summary ----------------------------------------------------------------
reset role;
set local role authenticated;
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
create temporary table s on commit drop as select public.portal_channel_summary('11111111-1111-1111-1111-111111111111', '2026-11-01', '2026-11-30') as j;
select pg_temp.expect((select (j->'ads'->0->>'spend')::numeric = 9000 and (j->'ads'->0->>'leads')::int = 5 from s), 'summary totals ad spend and leads');
select pg_temp.expect((select jsonb_array_length(j->'pipeline') = 2 from s), 'summary includes pipeline stages');
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect((select count(*) = 0 from public.portal_ad_daily) and (select count(*) = 0 from public.portal_crm_deals), 'client B sees no client A data');
select pg_temp.expect_error($$select public.portal_channel_summary('11111111-1111-1111-1111-111111111111', '2026-11-01', '2026-11-30')$$, 'client B cannot read A summary');
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect_error($$select public.portal_channel_summary('11111111-1111-1111-1111-111111111111', '2026-11-01', '2026-11-30')$$, 'outsider denied');
reset role;
set local role anon;
select pg_temp.expect_error($$select * from public.portal_ad_daily$$, 'anon denied');

-- Removing an integration deletes its credential and data -----------------------------
reset role;
set local role authenticated;
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select public.portal_remove_integration('11111111-1111-1111-1111-111111111111', 'hubspot');
reset role;
select pg_temp.expect((select count(*) = 1 from vault.secrets), 'credential deleted from vault');
select pg_temp.expect((select count(*) = 0 from public.portal_crm_deals), 'synced deals deleted');
select pg_temp.expect((select count(*) > 0 from portal_private.audit_log where table_name = 'portal_integrations'), 'connection changes audited');

\echo 'ALL CONNECTOR ACCESS TESTS PASSED'
rollback;
