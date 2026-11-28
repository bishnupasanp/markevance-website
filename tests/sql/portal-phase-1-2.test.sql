-- Access tests for portal/phase-1-2.sql. Every check runs as a real role with
-- a real JWT subject, inside a transaction that is rolled back at the end.
-- Run locally with scripts/test-portal-sql.sh, or against a Supabase project
-- in the SQL editor (fixtures roll back; nothing is kept).
\set ON_ERROR_STOP on
begin;

-- Fixture accounts and workspaces ------------------------------------------
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.example'),
  ('00000000-0000-0000-0000-0000000000a2', 'strategist@test.example'),
  ('00000000-0000-0000-0000-0000000000a3', 'sdr@test.example'),
  ('00000000-0000-0000-0000-0000000000b1', 'clienta-admin@test.example'),
  ('00000000-0000-0000-0000-0000000000b2', 'clienta-viewer@test.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'clientb-admin@test.example'),
  ('00000000-0000-0000-0000-0000000000d1', 'outsider@test.example');
insert into portal_private.admins(user_id) values ('00000000-0000-0000-0000-0000000000a1');
insert into public.portal_clients(id, name, website) values
  ('11111111-1111-1111-1111-111111111111', 'Client A', 'https://a.example'),
  ('22222222-2222-2222-2222-222222222222', 'Client B', 'https://b.example');
insert into public.portal_memberships(user_id, client_id, role) values
  ('00000000-0000-0000-0000-0000000000b1', '11111111-1111-1111-1111-111111111111', 'admin'),
  ('00000000-0000-0000-0000-0000000000b2', '11111111-1111-1111-1111-111111111111', 'viewer'),
  ('00000000-0000-0000-0000-0000000000c1', '22222222-2222-2222-2222-222222222222', 'admin');

create function pg_temp.act(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
end;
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
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL: %', p_label; end if;
end;
$$;
grant execute on all functions in schema pg_temp to public;

-- Owner sets up staff --------------------------------------------------------
set local role authenticated;
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select public.portal_set_staff('strategist@test.example', 'strategist');
select public.portal_set_staff('sdr@test.example', 'sdr');
select public.portal_assign_staff('strategist@test.example', '11111111-1111-1111-1111-111111111111', true);
select public.portal_assign_staff('sdr@test.example', '11111111-1111-1111-1111-111111111111', true);
select pg_temp.expect((select count(*) = 2 from public.portal_list_staff()), 'owner lists two staff');
select pg_temp.expect(public.portal_seed_onboarding('11111111-1111-1111-1111-111111111111') = 7, 'checklist seeded');

-- Non-owners cannot manage staff
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
select pg_temp.expect_error($$select public.portal_set_staff('outsider@test.example', 'sdr')$$, 'strategist cannot grant staff');
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select public.portal_assign_staff('sdr@test.example', '22222222-2222-2222-2222-222222222222', true)$$, 'client cannot assign staff');
select pg_temp.expect_error($$select * from public.portal_list_staff()$$, 'client cannot list staff');

-- Leads: staff only ------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
insert into public.portal_leads(name, company, email, budget_band) values ('Ram', 'Lead Co', 'ram@lead.example', '50k_100k');
select pg_temp.expect_error($$update public.portal_leads set triage = 'go'$$, 'triage needs a reason');
update public.portal_leads set triage = 'go', triage_reason = 'Budget and closer confirmed';
select pg_temp.expect(public.portal_import_leads('[{"external_id":"fs-1","name":"Sita","company":"S Co"},{"external_id":"fs-1","name":"Sita","company":"S Co"}]') = 1, 'import dedupes');
select pg_temp.expect(public.portal_import_leads('[{"external_id":"fs-1","name":"Sita","company":"S Co"}]') = 0, 're-import adds nothing');
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select pg_temp.expect((select count(*) = 2 from public.portal_leads), 'sdr reads leads');
select pg_temp.expect_error($$insert into public.portal_leads(name, company) values ('x', 'y')$$, 'sdr cannot add leads');
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect((select count(*) = 0 from public.portal_leads), 'client sees no leads');
select pg_temp.expect_error($$insert into public.portal_leads(name, company) values ('x', 'y')$$, 'client cannot add leads');
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
delete from public.portal_leads;
select pg_temp.expect((select count(*) = 2 from public.portal_leads), 'strategist delete removes nothing');

-- Meetings and briefs ---------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
insert into public.portal_meetings(id, client_id, account_name, contact_name, scheduled_at, published)
  values ('33333333-3333-3333-3333-333333333331', '11111111-1111-1111-1111-111111111111', 'Acme', 'Hari', now() + interval '2 days', true),
         ('33333333-3333-3333-3333-333333333332', '11111111-1111-1111-1111-111111111111', 'Draft Co', 'Gita', now() + interval '3 days', false);
select pg_temp.expect_error($$insert into public.portal_meetings(client_id, account_name, contact_name, scheduled_at)
  values ('22222222-2222-2222-2222-222222222222', 'X', 'Y', now())$$, 'sdr cannot brief unassigned client');
select pg_temp.expect_error($$update public.portal_meetings set client_id = '22222222-2222-2222-2222-222222222222'
  where id = '33333333-3333-3333-3333-333333333331'$$, 'meeting cannot move workspace');
select pg_temp.expect((select created_by = '00000000-0000-0000-0000-0000000000a3'::uuid and published_at is not null
  from public.portal_meetings where id = '33333333-3333-3333-3333-333333333331'), 'creator and publish time set by server');

select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect((select count(*) = 1 from public.portal_meetings), 'viewer sees published meeting only');
select pg_temp.expect_error($$select public.portal_record_meeting_outcome('33333333-3333-3333-3333-333333333331', 'attended')$$, 'viewer cannot record outcome');
update public.portal_meetings set status = 'attended';
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect((select status = 'booked' from public.portal_meetings where id = '33333333-3333-3333-3333-333333333331'), 'client direct update changed nothing');
select pg_temp.expect_error($$select public.portal_record_meeting_outcome('33333333-3333-3333-3333-333333333332', 'attended')$$, 'client cannot touch a draft');
select public.portal_record_meeting_outcome('33333333-3333-3333-3333-333333333331', 'opportunity', 'Demo booked with AE');
select pg_temp.expect((select status = 'opportunity' and outcome_by = '00000000-0000-0000-0000-0000000000b1'::uuid
  from public.portal_meetings where id = '33333333-3333-3333-3333-333333333331'), 'client admin records outcome');
select pg_temp.expect_error($$insert into public.portal_meetings(client_id, account_name, contact_name, scheduled_at)
  values ('11111111-1111-1111-1111-111111111111', 'X', 'Y', now())$$, 'client cannot create meetings');

select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect((select count(*) = 0 from public.portal_meetings), 'client B sees none of client A');
select pg_temp.expect_error($$select public.portal_record_meeting_outcome('33333333-3333-3333-3333-333333333331', 'no_show')$$, 'client B cannot touch client A');
select pg_temp.expect_error($$select public.portal_overview('11111111-1111-1111-1111-111111111111')$$, 'client B cannot open A overview');

-- Reports, metrics, documents and files --------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select pg_temp.expect_error($$insert into public.portal_reports(client_id, period_start, period_end, title)
  values ('11111111-1111-1111-1111-111111111111', '2026-11-01', '2026-11-30', 'Nov')$$, 'sdr cannot publish reports');
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
insert into public.portal_reports(client_id, period_start, period_end, title, file_path, published) values
  ('11111111-1111-1111-1111-111111111111', '2026-11-01', '2026-11-30', 'November', '11111111-1111-1111-1111-111111111111/nov-report.pdf', true),
  ('11111111-1111-1111-1111-111111111111', '2026-12-01', '2026-12-31', 'December draft', '11111111-1111-1111-1111-111111111111/dec-draft.pdf', false);
select pg_temp.expect_error($$insert into public.portal_reports(client_id, period_start, period_end, title, file_path)
  values ('11111111-1111-1111-1111-111111111111', '2026-11-01', '2026-11-30', 'Bad', '22222222-2222-2222-2222-222222222222/x.pdf')$$, 'report file must be in own folder');
select pg_temp.expect_error($$insert into public.portal_reports(client_id, period_start, period_end, title, file_path)
  values ('11111111-1111-1111-1111-111111111111', '2026-11-01', '2026-11-30', 'Bad', '11111111-1111-1111-1111-111111111111/../x.pdf')$$, 'path traversal rejected');
insert into public.portal_monthly_metrics(client_id, month, leads, qualified, booked, attended, opportunities, published)
  values ('11111111-1111-1111-1111-111111111111', '2026-11-01', 40, 12, 5, 4, 2, true);
select pg_temp.expect_error($$insert into public.portal_monthly_metrics(client_id, month, leads, qualified)
  values ('11111111-1111-1111-1111-111111111111', '2026-10-01', 5, 9)$$, 'qualified cannot exceed leads');
select pg_temp.expect_error($$insert into public.portal_monthly_metrics(client_id, month)
  values ('22222222-2222-2222-2222-222222222222', '2026-11-01')$$, 'strategist cannot write unassigned client');
insert into storage.objects(bucket_id, name) values
  ('portal-files', '11111111-1111-1111-1111-111111111111/nov-report.pdf'),
  ('portal-files', '11111111-1111-1111-1111-111111111111/dec-draft.pdf');
select pg_temp.expect_error($$insert into storage.objects(bucket_id, name) values ('portal-files', '22222222-2222-2222-2222-222222222222/x.pdf')$$, 'strategist cannot upload to client B');
select pg_temp.expect_error($$insert into storage.objects(bucket_id, name) values ('portal-files', '11111111-1111-1111-1111-111111111111/../../x.pdf')$$, 'upload path traversal rejected');

select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect((select count(*) = 1 from public.portal_reports), 'viewer sees published report only');
select pg_temp.expect((select count(*) = 1 from storage.objects), 'viewer downloads only the published file');
select pg_temp.expect_error($$insert into storage.objects(bucket_id, name) values ('portal-files', '11111111-1111-1111-1111-111111111111/mine.pdf')$$, 'client cannot upload');
select pg_temp.expect((public.portal_overview('11111111-1111-1111-1111-111111111111')->'metrics'->>'opportunities') = '2', 'overview shows published metrics');
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect((select count(*) = 0 from storage.objects), 'client B downloads nothing of A');

-- Onboarding -------------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select public.portal_set_onboarding_done((select id from public.portal_onboarding_items where position = 50), true);
select pg_temp.expect_error($$select public.portal_set_onboarding_done((select id from public.portal_onboarding_items where position = 20), true)$$, 'client cannot tick a Markevance item');
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_error($$select public.portal_set_onboarding_done((select id from public.portal_onboarding_items where position = 60), true)$$, 'viewer cannot tick items');

-- Approvals --------------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
insert into public.portal_approvals(id, client_id, kind, title) values
  ('44444444-4444-4444-4444-444444444441', '11111111-1111-1111-1111-111111111111', 'landing_page', 'LP v2');
select pg_temp.expect_error($$update public.portal_approvals set status = 'approved' where id = '44444444-4444-4444-4444-444444444441'$$, 'staff cannot approve on client''s behalf');
select pg_temp.expect_error($$insert into public.portal_approvals(client_id, kind, title, status)
  values ('11111111-1111-1111-1111-111111111111', 'other', 'x', 'approved')$$, 'staff cannot create pre-approved items');
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_error($$select public.portal_decide_approval('44444444-4444-4444-4444-444444444441', 'approved')$$, 'viewer cannot approve');
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect_error($$select public.portal_decide_approval('44444444-4444-4444-4444-444444444441', 'changes_requested', '  ')$$, 'change request needs a note');
select public.portal_decide_approval('44444444-4444-4444-4444-444444444441', 'changes_requested', 'Use the new logo');
select pg_temp.expect_error($$select public.portal_decide_approval('44444444-4444-4444-4444-444444444441', 'approved')$$, 'decided item is closed');
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
update public.portal_approvals set status = 'pending', title = 'LP v3' where id = '44444444-4444-4444-4444-444444444441';
select pg_temp.expect((select decided_by is null and decision_note is null from public.portal_approvals), 're-sent item clears old decision');

-- Requests and comments -------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select public.portal_create_request('11111111-1111-1111-1111-111111111111', 'Pause Meta ads', 'Budget review this week', 'high');
select public.portal_add_comment('request', (select id from public.portal_requests limit 1), 'Thanks');
select public.portal_add_comment('approval', '44444444-4444-4444-4444-444444444441', 'Looks good now');
select pg_temp.expect_error($$insert into public.portal_comments(client_id, subject_type, subject_id, body)
  values ('11111111-1111-1111-1111-111111111111', 'request', gen_random_uuid(), 'x')$$, 'comments only through the function');
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_error($$select public.portal_create_request('11111111-1111-1111-1111-111111111111', 'x', 'y')$$, 'viewer cannot raise requests');
select pg_temp.expect_error($$select public.portal_add_comment('request', (select id from public.portal_requests limit 1), 'x')$$, 'viewer cannot comment');
select pg_temp.expect((select count(*) = 2 from public.portal_comments), 'viewer reads comments');
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect((select count(*) = 0 from public.portal_comments) and (select count(*) = 0 from public.portal_requests), 'client B sees no A requests or comments');
select pg_temp.expect_error($$select public.portal_add_comment('approval', '44444444-4444-4444-4444-444444444441', 'x')$$, 'client B cannot comment on A');

-- Rate limit: a client admin can raise at most 20 requests a day
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  for i in 1..20 loop perform public.portal_create_request('22222222-2222-2222-2222-222222222222', 'r' || i, null); end loop;
end $$;
select pg_temp.expect_error($$select public.portal_create_request('22222222-2222-2222-2222-222222222222', 'one too many', null)$$, 'request rate limit');

-- Definitions are versioned and append-only ----------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
select pg_temp.expect(public.portal_publish_definitions('11111111-1111-1111-1111-111111111111', 'Nepal SaaS 5-50 staff', 'Form or reply', 'Budget + authority', 'Scheduled call', 'AE accepted', '2026-11-29', 'Client CEO') = 1, 'definitions v1');
select pg_temp.expect(public.portal_publish_definitions('11111111-1111-1111-1111-111111111111', 'Nepal SaaS 10-50 staff', null, null, null, null, null, null) = 2, 'definitions v2');
select pg_temp.expect_error($$update public.portal_definitions set icp = 'rewritten'$$, 'definitions cannot be edited');
select pg_temp.expect_error($$insert into public.portal_definitions(client_id, version) values ('11111111-1111-1111-1111-111111111111', 9)$$, 'definitions only through the function');

-- Campaigns -----------------------------------------------------------------------
insert into public.portal_campaigns(id, client_id, channel, name) values
  ('55555555-5555-5555-5555-555555555551', '11111111-1111-1111-1111-111111111111', 'meta', 'Lead form test');
insert into public.portal_campaign_months(campaign_id, client_id, month, spend)
  values ('55555555-5555-5555-5555-555555555551', '22222222-2222-2222-2222-222222222222', '2026-11-01', 15000);
select pg_temp.expect((select client_id = '11111111-1111-1111-1111-111111111111'::uuid from public.portal_campaign_months), 'campaign month takes the campaign''s workspace');

-- Effort -----------------------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
insert into public.portal_effort_entries(client_id, user_id, week_of, hours)
  values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000a2', '2026-11-23', 6);
select pg_temp.expect((select user_id = '00000000-0000-0000-0000-0000000000a3'::uuid from public.portal_effort_entries), 'effort is always logged as yourself');
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect((select count(*) = 0 from public.portal_effort_entries), 'clients never see effort');

-- Outsiders and anonymous ---------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect((select count(*) from public.portal_clients) + (select count(*) from public.portal_meetings)
  + (select count(*) from public.portal_reports) + (select count(*) from public.portal_onboarding_items)
  + (select count(*) from public.portal_approvals) + (select count(*) from storage.objects) = 0, 'outsider sees nothing');
select pg_temp.expect_error($$select * from public.portal_audit_entries()$$, 'outsider cannot read the audit log');
select pg_temp.expect_error($$select * from portal_private.audit_log$$, 'private schema closed to browsers');

reset role;
set local role anon;
select pg_temp.expect_error($$select * from public.portal_meetings$$, 'anon cannot read meetings');
select pg_temp.expect_error($$select public.portal_overview('11111111-1111-1111-1111-111111111111')$$, 'anon cannot call functions');

-- Audit log ------------------------------------------------------------------------------
reset role;
set local role authenticated;
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect((select count(*) > 20 from public.portal_audit_entries(null, 500)), 'owner reads audit entries');
select pg_temp.expect((select bool_and(actor_role = 'client') from public.portal_audit_entries('11111111-1111-1111-1111-111111111111', 500)
  where table_name = 'portal_comments'), 'comments attributed to the client');
select pg_temp.expect((select count(*) = 0 from public.portal_audit_entries(null, 500) where 'contact_email' = any(changed)), 'audit stores column names only');
reset role;

-- Operations the admin screens perform ----------------------------------------
reset role;
set local role authenticated;
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
-- Monthly numbers are saved with an upsert on (client_id, month).
insert into public.portal_monthly_metrics(client_id, month, leads, qualified, booked, attended, opportunities, published)
  values ('11111111-1111-1111-1111-111111111111', '2026-11-01', 50, 20, 8, 6, 3, true)
  on conflict (client_id, month) do update set leads = excluded.leads, qualified = excluded.qualified,
    booked = excluded.booked, attended = excluded.attended, opportunities = excluded.opportunities;
select pg_temp.expect((select leads = 50 from public.portal_monthly_metrics where month = '2026-11-01'), 'strategist upserts a month');
-- Members list with roles for the Team screen.
select pg_temp.expect((select count(*) = 2 from public.portal_memberships where client_id = '11111111-1111-1111-1111-111111111111'), 'strategist reads assigned client members');
select pg_temp.expect_error($$select * from public.portal_list_members()$$, 'member email list stays owner-only');
select public.portal_set_member_role('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000b2', 'admin');
select public.portal_set_member_role('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000b2', 'viewer');
select pg_temp.expect_error($$select public.portal_set_member_role('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-0000000000c1', 'viewer')$$, 'strategist cannot change roles on other clients');
-- Approvals: withdraw a pending item; documents: toggle visibility; requests: status.
update public.portal_approvals set status = 'withdrawn' where id = '44444444-4444-4444-4444-444444444441';
select pg_temp.expect((select status = 'withdrawn' from public.portal_approvals where id = '44444444-4444-4444-4444-444444444441'), 'strategist withdraws approval');
update public.portal_requests set status = 'waiting_on_client' where client_id = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect((select bool_and(status = 'waiting_on_client') from public.portal_requests where client_id = '11111111-1111-1111-1111-111111111111'), 'strategist updates request status');
insert into public.portal_documents(client_id, kind, title, file_path, visible_to_client)
  values ('11111111-1111-1111-1111-111111111111', 'invoice', 'Nov invoice', '11111111-1111-1111-1111-111111111111/1764300000000-nov.pdf', false);
update public.portal_documents set visible_to_client = true where title = 'Nov invoice';
insert into public.portal_onboarding_items(client_id, label, owner, category, position)
  values ('11111111-1111-1111-1111-111111111111', 'Share Google Ads access', 'client', 'access', 80);
select public.portal_set_onboarding_done((select id from public.portal_onboarding_items where position = 20), true);
select pg_temp.expect((select done from public.portal_onboarding_items where position = 20), 'strategist ticks a Markevance step');
-- SDR may log effort and briefs but not numbers or roles.
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select pg_temp.expect_error($$insert into public.portal_monthly_metrics(client_id, month) values ('11111111-1111-1111-1111-111111111111', '2026-08-01')$$, 'sdr cannot enter numbers');
select pg_temp.expect_error($$select public.portal_set_member_role('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000b2', 'admin')$$, 'sdr cannot change roles');
reset role;

\echo 'ALL PORTAL ACCESS TESTS PASSED'
rollback;
