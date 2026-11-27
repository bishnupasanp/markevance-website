-- Run against the connected project after portal/admin.sql. Every fixture rolls back.
begin;
create temporary table portal_qa_users(kind text, user_id uuid, client_id uuid) on commit drop;
insert into portal_qa_users values ('admin',gen_random_uuid(),gen_random_uuid()),('a',gen_random_uuid(),gen_random_uuid()),('b',gen_random_uuid(),gen_random_uuid());
grant select on portal_qa_users to authenticated, anon, service_role;
insert into auth.users(id,email) select user_id,'portal-qa-'||user_id||'@example.invalid' from portal_qa_users;
insert into portal_private.admins(user_id) select user_id from portal_qa_users where kind='admin';
insert into public.portal_clients(id,name,website) select client_id,'Portal QA '||kind,'https://example.invalid' from portal_qa_users where kind in ('a','b');
insert into public.portal_memberships(user_id,client_id) select user_id,client_id from portal_qa_users where kind in ('a','b');
insert into public.portal_tasks(client_id,title,category,status,due_date) select client_id,'Fixture '||kind,'QA','planned',current_date from portal_qa_users where kind in ('a','b');
insert into public.portal_connections(client_id,provider,property_id) select client_id,'ga4','123' from portal_qa_users where kind in ('a','b');

select set_config('request.jwt.claim.sub',(select user_id::text from portal_qa_users where kind='a'),true);
set local role authenticated;
do $$
begin
  if public.portal_is_admin() then raise exception 'Customer gained admin status'; end if;
  if (select count(*) from public.portal_tasks)<>1 then raise exception 'Cross-client task isolation failed'; end if;
  if (select count(*) from public.portal_connections)<>1 then raise exception 'Cross-client source isolation failed'; end if;
  begin perform public.portal_list_members(); raise exception 'Customer enumerated Auth accounts'; exception when insufficient_privilege then null; end;
  begin insert into portal_private.admins(user_id) values(auth.uid()); raise exception 'Customer granted admin rights'; exception when insufficient_privilege then null; end;
  begin insert into public.portal_tasks(client_id,title,category,status,due_date) values((select client_id from portal_qa_users where kind='a'),'Unauthorized','QA','planned',current_date); raise exception 'Customer created a task'; exception when insufficient_privilege then null; end;
  update public.portal_tasks set title='Unauthorized';
  if found then raise exception 'Customer updated tasks'; end if;
  delete from public.portal_tasks;
  if found then raise exception 'Customer deleted tasks'; end if;
  begin perform public.portal_save_connection((select client_id from portal_qa_users where kind='a'),'ga4','999'); raise exception 'Customer changed a source'; exception when insufficient_privilege then null; end;
  if has_function_privilege('authenticated','public.portal_prepare_invitation(uuid,uuid,text)','execute') then raise exception 'Browser can send admin invitations directly'; end if;
  if has_function_privilege('authenticated','public.portal_publish_sync(uuid,text,uuid,jsonb,text)','execute') then raise exception 'Browser can publish privileged sync results'; end if;
  if has_column_privilege('authenticated','public.portal_connections','sync_token','select') then raise exception 'Sync lease exposed'; end if;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub',(select user_id::text from portal_qa_users where kind='b'),true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.portal_tasks)<>1 or exists(select 1 from public.portal_tasks where title='Fixture a') then raise exception 'Second customer isolation failed'; end if;
end; $$;
reset role;
set local role anon;
do $$ begin
  begin perform * from public.portal_tasks; raise exception 'Anonymous task access'; exception when insufficient_privilege then null; end;
  begin perform public.portal_is_admin(); raise exception 'Anonymous admin RPC access'; exception when insufficient_privilege then null; end;
end; $$;
reset role;

select set_config('request.jwt.claim.sub',(select user_id::text from portal_qa_users where kind='admin'),true);
set local role authenticated;
do $$
declare old_updated timestamptz; task_id uuid;
begin
  if not public.portal_is_admin() then raise exception 'Admin role unavailable'; end if;
  if (select count(*) from public.portal_tasks where client_id in (select client_id from portal_qa_users))<>2 then raise exception 'Admin client scope failed'; end if;
  if (select count(*) from public.portal_list_members() where client_id in (select client_id from portal_qa_users))<>2 then raise exception 'Admin member view failed'; end if;
  insert into public.portal_tasks(client_id,title,category,status,due_date) values((select client_id from portal_qa_users where kind='a'),'Admin published task','QA','active',current_date) returning id,updated_at into task_id,old_updated;
  update public.portal_tasks set title='Admin edited task' where id=task_id and updated_at=old_updated;
  if not found or (select updated_at from public.portal_tasks where id=task_id)=old_updated then raise exception 'Task edit concurrency guard failed'; end if;
  update public.portal_tasks set title='Stale task write' where id=task_id and updated_at=old_updated;
  if found then raise exception 'Stale task write succeeded'; end if;
  perform public.portal_save_connection((select client_id from portal_qa_users where kind='a'),'search_console','sc-domain:example.invalid');
end;
$$;
reset role;

-- Helpers execute with their owner privileges. Verify their service-only grants
-- separately so inspection of the resulting fixture snapshots stays privileged.
do $$
declare client uuid; lease jsonb; report jsonb; saved jsonb; prepared jsonb; actor uuid;
begin
  if not has_function_privilege('service_role','public.portal_prepare_invitation(uuid,uuid,text)','execute') then raise exception 'Invitation server permission missing'; end if;
  if not has_function_privilege('service_role','public.portal_publish_sync(uuid,text,uuid,jsonb,text)','execute') then raise exception 'Reporting server permission missing'; end if;
  select client_id into client from portal_qa_users where kind='a';
  select user_id into actor from portal_qa_users where kind='admin';
  prepared := public.portal_prepare_invitation(actor,client,'new-qa-'||client||'@example.invalid');
  if prepared->>'request_id' is null then raise exception 'Invitation reservation failed'; end if;
  perform public.portal_finish_invitation((prepared->>'request_id')::uuid,null,'Fixture email failure');
  if not exists(select 1 from public.portal_invitations where id=(prepared->>'request_id')::uuid and status='failed') then raise exception 'Email failure reported success'; end if;
  prepared := public.portal_prepare_invitation(actor,client,(select 'portal-qa-'||user_id||'@example.invalid' from portal_qa_users where kind='b'));
  if prepared->>'assigned'<>'true' then raise exception 'Existing account recovery failed'; end if;

  report := jsonb_build_object('periodDays',7,'periodStart','2026-11-06','periodEnd','2026-11-12','updatedAt','2026-11-15','metrics',jsonb_build_array(jsonb_build_object('key','search','label','Search clicks','value',5,'previous',3,'unit','number')));
  lease := public.portal_claim_sync(client,'search_console');
  if not public.portal_publish_sync(client,'search_console',(lease->>'sync_token')::uuid,jsonb_build_array(report),null) then raise exception 'Search publication failed'; end if;
  select snapshot into saved from public.portal_snapshots where client_id=client and period_days=7;
  if saved->>'trafficAvailable'<>'false' or saved->'daily'<>'[]'::jsonb then raise exception 'Unavailable traffic fabricated'; end if;

  lease := public.portal_claim_sync(client,'ga4');
  report := report||jsonb_build_object('trafficAvailable',true,'daily',(select jsonb_agg(jsonb_build_object('date',to_char(day,'YYYY-MM-DD'),'visits',10,'previous',8)) from generate_series('2026-11-06'::date,'2026-11-12'::date,interval '1 day') day),'channels',jsonb_build_array(jsonb_build_object('name','Direct','visits',70,'color','#1d63ed')),'metrics',jsonb_build_array(jsonb_build_object('key','visits','label','Website visits','value',70,'previous',56,'unit','number')));
  perform public.portal_publish_sync(client,'ga4',(lease->>'sync_token')::uuid,jsonb_build_array(report),null);
  select snapshot into saved from public.portal_snapshots where client_id=client and period_days=7;
  if jsonb_array_length(saved->'metrics')<>2 or jsonb_array_length(saved->'daily')<>7 then raise exception 'Provider merging lost data'; end if;
  lease := public.portal_claim_sync(client,'search_console');
  begin
    perform public.portal_publish_sync(client,'search_console',(lease->>'sync_token')::uuid,jsonb_build_array(report||'{"periodEnd":"2026-11-11"}'::jsonb),null);
    raise exception 'Older provider period replaced a newer report';
  exception when raise_exception then
    if sqlerrm<>'Reporting dates advanced. Retry the sync.' then raise; end if;
  end;
  lease := public.portal_claim_sync(client,'ga4');
  perform public.portal_publish_sync(client,'ga4',(lease->>'sync_token')::uuid,'[]'::jsonb,'Fixture upstream failure');
  if (select snapshot from public.portal_snapshots where client_id=client and period_days=7)<>saved then raise exception 'Failed sync replaced report'; end if;
end;
$$;
reset role;

do $$
declare client uuid; lease jsonb; saved jsonb; stamp timestamptz;
begin
  select client_id into client from portal_qa_users where kind='a';
  lease := public.portal_claim_sync(client,'ga4');
  perform public.portal_save_connection(client,'ga4','456');
  if public.portal_publish_sync(client,'ga4',(lease->>'sync_token')::uuid,'[]'::jsonb,null) then raise exception 'Superseded source published stale data'; end if;
  select snapshot,updated_at into saved,stamp from public.portal_snapshots where client_id=client and period_days=7;
  perform public.portal_import_report(client,saved,stamp);
  begin perform public.portal_import_report(client,saved,stamp); raise exception 'Stale manual report overwritten'; exception when raise_exception then if sqlerrm<>'Reporting changed. Refresh before publishing.' then raise; end if; end;
end;
$$;
rollback;
