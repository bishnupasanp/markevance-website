-- Daily connector sync schedule. Run in the Supabase SQL editor AFTER
-- phase-3-connectors.sql and after deploying the portal-sync function.
-- Uses pg_cron + pg_net (both free on Supabase). The service key is read from
-- Vault at run time, so it never appears in cron.job or in this file.
--
-- Before running, store the key once (Dashboard > Project Settings > API keys,
-- the secret / service_role key):
--   select vault.create_secret('<service key>', 'portal_sync_service_key');

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Every 30 minutes the function syncs up to 4 connections that have not been
-- tried in 20 hours, so each connection syncs about once a day and a large
-- client list is spread across the day (stays inside free Edge Function limits).
select cron.unschedule('portal-sync-due')
where exists (select 1 from cron.job where jobname = 'portal-sync-due');

select cron.schedule(
  'portal-sync-due',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := 'https://wnmsdnlxqdvkbaahnmms.supabase.co/functions/v1/portal-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets
        where name = 'portal_sync_service_key'
      )
    ),
    body := '{"action":"sync_due"}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);

-- Check:   select * from cron.job_run_details order by start_time desc limit 5;
-- Stop:    select cron.unschedule('portal-sync-due');
