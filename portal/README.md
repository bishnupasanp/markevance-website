# Client portal setup

The first version includes sign-in, password recovery, workspace membership,
performance charts, delivery progress, period selection, and CSV exports. The
sample workspace contains synthetic data for `northstar.example` and is visibly
labelled throughout. Customer data loads only after Supabase verifies the user
and database row-level policies authorize their assigned client.

## Local preview

Run the existing Astro development server with `npm run dev`. Open
`/client-portal/` for sign-in or `/client-portal/dashboard/?demo=1` for the sample.
Sign-in is disabled until both public Supabase settings are configured. A normal
dashboard request shows an account/setup message and never falls back to sample
data. Public markup contains the interface shell and synthetic sample fixture.

## Enable customer accounts

1. Create or select a Supabase project and apply `portal/schema.sql` in its SQL
   editor. Disable public signup in Auth settings. Set the password policy to at
   least 12 characters and enable available password and rate-limit protections.
2. Set the production Site URL to `https://markevance.com/client-portal/` and allow the exact
   redirect `https://markevance.com/client-portal/`. Add the corresponding local
   URL while testing. Review the project's authentication email delivery before
   inviting customers. Hosting email and DNS settings are separate configuration.
3. Copy the project's HTTPS URL and **publishable** key into local `.env` using
   the variables in `.env.example`. The build deliberately rejects secret keys
   and legacy JWT-shaped keys. Rebuild after configuring the public values.
4. Invite a customer through Supabase Auth. Create their row in `portal_clients`
   and link the Auth user UUID to that client's UUID in `portal_memberships`.
   The initial version displays the first membership returned for an account.
5. Publish a validated `PortalSnapshot` JSON object to `portal_snapshots`, keyed
   by that client and a 7-, 28-, or 90-day period. The TypeScript shape and runtime
   validation live in `src/lib/portal/model.ts`. `src/data/portal-demo.ts` shows
   the expected structure. Sample values are never imported into real accounts.

GA4, Search Console, CRM, uptime, and CMS connectors require their own authorized
data pipelines. This version reads owner-published reporting snapshots. It does
not automatically collect analytics or change customer websites. Integration
statuses currently identify these sources as awaiting connection.

## Verification before customer launch

- Run Astro, existing tests, portal regression tests, formatting, and build checks.
- Verify signup is disabled and an unassigned user gets an empty access state.
- With two real test users assigned to different clients, request each other's
  client and snapshot IDs directly through Supabase. Both requests must return no
  rows. Anonymous reads and authenticated inserts/updates/deletes must be denied.
- Test invite and recovery links, invalid credentials, session expiry, sign-out,
  browser back navigation, and storage isolation in a real configured project.
- Connect approved data sources and confirm dates, attribution, and totals with
  source reports. Review privacy information before inviting real clients.

Sessions use tab-scoped sessionStorage through the supported Supabase client.
Client rows render as text and numeric chart primitives. Only the portal pages
allow connections to the configured project. Marketing pages keep their existing
connection and form policies. Private service keys never belong in this codebase.

Account invitations, password recovery and reporting should be exercised with
the intended client accounts before customer use.

The connected production project is `markevance` (`wnmsdnlxqdvkbaahnmms`) in
Singapore. Its portal tables and policies are applied. Anonymous access and
client writes are denied, and a rolled-back two-account database check verified
workspace isolation and the empty state for unassigned accounts. Production and
local portal redirects are configured. Account invitations and published client
reports are managed separately from the website build.

## Administration

The admin area is `/client-portal/admin/`. Apply `portal/admin.sql` once after the
base schema for a new project. The connected Markevance project already has these
changes. The confirmed `pasabishnu35@gmail.com` account is the initial administrator.
Admin membership is stored in the unexposed `portal_private.admins` table and is
provisioned by the project owner. Browser accounts cannot grant administrator access.

Admins can create and edit clients, invite or assign customers, remove workspace
access, publish work items, import validated reports, and configure and sync approved
Google reporting properties. Invitations and source syncs use the `portal-admin`
Supabase Edge Function. Its gateway JWT check is disabled because the function
explicitly verifies the bearer token with Auth and checks `portal_is_admin()` before
any admin operation. Service keys stay in the Edge Function environment.

Task updates live in `portal_tasks` and are available to clients before reports
exist. The migration preserves work items from each client's latest existing
snapshot. Report imports use an optimistic
version check. Task edits compare the server-managed update timestamp. Source syncs
use leases, reject superseded source configurations, and merge matching periods
across providers. A failed Google sync retains the last published report.

### Google reporting setup

1. Create and configure a GA4 property and website measurement separately, including
   the website's privacy and consent handling. This admin release contains no new
   visitor-tracking script. Create and verify the Search Console property.
2. Enable Google Analytics Data API and Search Console API in the reporting Google
   Cloud project. Create a service account. Store its JSON credential directly in
   Supabase Edge Function Secrets as `PORTAL_GOOGLE_SERVICE_ACCOUNT`.
3. Grant that service account Viewer access to each GA4 property and access to its
   Search Console property. The admin connection screen shows the account email
   after the credential is configured. Credentials belong in Supabase secrets.
4. Save the numeric GA4 property ID and exact Search Console property address in
   the selected client workspace. Use **Sync now** to verify access and publish the
   7-, 28-, and 90-day periods. Compare dates and totals with Google before customer use.

The GA4 connector reports sessions as visits, engagement rate and acquisition
channels. Search Console reports web search clicks, impressions and click-through
rate. Reporting ends three UTC calendar days before the sync to allow provider
processing. GA4 dates follow the property's reporting timezone, and Search Console
uses its own reporting timezone. Search-only reports keep visit charts unavailable.
No enquiry or sales metric is inferred from visits.

An authenticated scheduler can call `portal-admin` with `{ "action": "sync_due" }`.
Use the project's server-side service credential as its bearer token, stored in a
secret manager such as Supabase Vault. Never place it in a browser or repository.
The handler processes four sources per call, prioritizes the oldest attempt and
retries each source after six hours. Enable an hourly server-side schedule after
Google access is verified. A scheduler has not been enabled for the unconfigured
Google properties.

Run `tests/portal-admin.sql` against the connected project for rollback-only checks
of administrator permissions, customer isolation, denied writes, invitation
recovery, provider merges and stale updates. Fixture accounts and reports roll back.
`npm test` also covers reporting normalization and missing Analytics data.

The advisors flag authenticated security-definer RPCs. These are intentionally
exposed, use a fixed empty search path, and check the caller's admin registry entry.
`portal_is_admin()` returns only the caller's own status. The private admin table
has default-deny RLS and no browser privileges. Leaked-password protection remains
unavailable on the current Free plan.

## Phases 1 and 2 (`portal/phase-1-2.sql`)

Apply once in the Supabase SQL editor, after `schema.sql` and `admin.sql`. The
file runs in one transaction and refuses to run twice. Existing clients, members,
tasks, reports and Google connections are kept; existing members become client
admins.

### Who can do what

| Role          | How it is granted                                                                    | Can do                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Owner         | Row in `portal_private.admins`                                                       | Everything, including staff, audit log and deleting leads                                                                     |
| Strategist    | `portal_set_staff(email, 'strategist')` + `portal_assign_staff(email, client, true)` | Leads; plan, publish and upload for assigned clients                                                                          |
| SDR           | `portal_set_staff(email, 'sdr')` + assignment                                        | Read leads; write meeting briefs and requests for assigned clients                                                            |
| Client admin  | Membership with role `admin` (default)                                               | Read own workspace; record meeting outcomes, tick client checklist items, approve or request changes, raise requests, comment |
| Client viewer | `portal_set_member_role(client, user, 'viewer')`                                     | Read own workspace only                                                                                                       |

Clients never write tables directly: every client action goes through a function
that checks the caller, validates input and applies a rate limit. Staff cannot
approve on a client's behalf, records cannot move between workspaces, and the
server sets `created_by`, timestamps and publish times.

### What was added

- Phase 1: `portal_leads` (Formspree leads, triage with a required reason, CSV
  import via `portal_import_leads`), `portal_engagements`, `portal_meetings`
  (handoff briefs; clients see published ones), `portal_monthly_metrics`
  (leads, qualified, booked, attended, opportunities kept separate),
  `portal_reports` (5-part summary plus optional PDF), `portal_documents`,
  `portal_onboarding_items` (`portal_seed_onboarding` adds the standard 7 steps),
  member roles, staff roles, and `portal_overview(client)` for the Overview screen.
- Phase 2: `portal_approvals` (`portal_decide_approval`), `portal_requests`
  (`portal_create_request`, `portal_close_request`), `portal_comments`
  (`portal_add_comment`), `portal_campaigns` and `portal_campaign_months`,
  versioned `portal_definitions` (`portal_publish_definitions`, append-only),
  `portal_content_items`, `portal_effort_entries` (staff only) and
  `portal_library_items` (staff only).
- An append-only audit log of who changed which columns (not the values), read
  with `portal_audit_entries()` by the owner only.
- The private `portal-files` storage bucket (25 MB per file; PDF, images, CSV and
  Office files). Paths are `<client_id>/<file-name>`; staff templates use
  `library/<file-name>`. A client can download a file only when it is attached to
  a published report, a visible document or an approval in their own workspace.

### Testing

`scripts/test-portal-sql.sh` builds a throwaway local Postgres database with
Supabase stand-ins (`tests/sql/supabase-stub.sql`), applies all migrations and runs
`tests/portal-admin.sql` plus `tests/sql/portal-phase-1-2.test.sql`. The second
file signs in as owner, strategist, SDR, client admin, client viewer, a second
client, an outsider and an anonymous visitor, and checks each can do exactly what
the table above allows. Both files roll back, so they can also be run in the
Supabase SQL editor after applying the migration. `npm test` includes static
checks that every new table has RLS and auditing.

### Email: send Auth emails through Resend (free)

Supabase's built-in sender is for testing only and has very low limits. Resend's
free plan allows 100 emails a day and 3,000 a month, which is plenty for invites
and password resets.

1. Create a Resend account and add the domain `markevance.com` (or a subdomain
   such as `mail.markevance.com`). Add the DNS records Resend shows (SPF/DKIM TXT
   and MX for the return path) wherever the domain's DNS is managed, then verify.
2. In Resend, create an SMTP API key with sending access only.
3. In Supabase: Authentication > Emails > SMTP Settings > Enable custom SMTP.
   Host `smtp.resend.com`, port `465`, username `resend`, password = the API key,
   sender `no-reply@markevance.com`, sender name `Markevance`.
4. Authentication > Rate limits: keep email sending low (for example 30 per hour).
   Disable click tracking in Resend so sign-in links are not rewritten.
5. Send yourself an invite and a password reset to confirm delivery.

Keep public sign-up disabled. Only invited accounts can sign in.

### Backups and keep-alive (free)

`.github/workflows/portal-backup.yml` runs daily on GitHub Actions. It pings the
project (Free projects pause after a week of inactivity), dumps the portal
schemas, encrypts the dump with [age](https://age-encryption.org) and keeps it
for 30 days as a workflow artifact. The repository is public, so the workflow
refuses to run without encryption.

1. On your own computer: `age-keygen -o markevance-backup.key`. Store this file
   offline (password manager or USB). The `age1...` line it prints is the public key.
2. GitHub > Settings > Secrets and variables > Actions, add `SUPABASE_DB_URL`
   (Supabase > Connect > Session pooler), `BACKUP_AGE_RECIPIENT` (the `age1...` key),
   `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
3. Actions > Portal backup > Run workflow, and check the artifact appears.
4. To restore: download the artifact, `age -d -i markevance-backup.key portal-*.dump.age > portal.dump`,
   then `pg_restore --no-owner --no-privileges -d "<target db url>" portal.dump`.

GitHub disables scheduled workflows after 60 days without a commit in the
repository; re-enable it under Actions if that happens. Files in Storage are not
in the dump; keep the originals of reports and contracts elsewhere too.

### Free plan limits to watch

500 MB database, 1 GB file storage, 5 GB egress, 50,000 monthly active users,
two active projects, pause after a week of inactivity, no automatic backups and no
leaked-password protection. Upgrade to Pro when a client depends on the portal
daily and the backup workflow alone is not enough.

## Phase 3: connected tools (`portal/phase-3-connectors.sql`)

Syncs Meta Ads, Google Ads, HubSpot deals and Brevo email campaigns into the portal once a day. Clients see the data on their dashboard and never see tokens.

### Security model

- Browsers can only **read** synced rows (RLS: same `portal_can_read` rule as the rest of the workspace). Only the `service_role` can write.
- Per-client keys (HubSpot, Brevo) are stored in **Supabase Vault**. Browsers cannot read the `secret_id` or `sync_token` columns, and keys are never shown again after saving.
- Agency-wide credentials (Meta, Google Ads) live only in Edge Function secrets.
- A sync claims a 10-minute lease with a random token. A late or duplicate run cannot overwrite newer data.
- Provider errors are reduced to fixed messages, so tokens or API responses never reach the database or the screen.
- Disconnecting a tool deletes its Vault key and all data synced from it. Saves, pauses and removals are written to the audit log.

### Setup

1. Run `portal/phase-3-connectors.sql` in the SQL editor (after Phases 1 and 2).
2. Deploy the function: `supabase functions deploy portal-sync --no-verify-jwt` (it checks the caller itself, like `portal-admin`).
3. Set the function secrets you need (`supabase secrets set NAME=value`):

| Tool       | Secrets / per-client key                                                                                                                                                                               | How to get it                                                                                                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Meta Ads   | `PORTAL_META_TOKEN` (optional `PORTAL_META_API_VERSION`, default `v27.0`)                                                                                                                              | Business Settings > System users > add a system user, assign each client ad account (view performance), generate a token with `ads_read`.                                                                                                                                 |
| Google Ads | `PORTAL_GOOGLE_ADS_DEVELOPER_TOKEN`, `PORTAL_GOOGLE_ADS_CLIENT_ID`, `PORTAL_GOOGLE_ADS_CLIENT_SECRET`, `PORTAL_GOOGLE_ADS_REFRESH_TOKEN`, `PORTAL_GOOGLE_ADS_LOGIN_CUSTOMER_ID` (your manager account) | Apply for a developer token in your Google Ads manager account (API Center). **Basic access needs Google's approval**; test access only works on test accounts. Create an OAuth client in Google Cloud and a refresh token for a user with access to the manager account. |
| HubSpot    | Per-client private app token, entered in the admin screen                                                                                                                                              | In the client's HubSpot: Settings > Integrations > Private apps, scopes `crm.objects.deals.read` and `crm.schemas.deals.read`.                                                                                                                                            |
| Brevo      | Per-client API key, entered in the admin screen                                                                                                                                                        | In the client's Brevo: SMTP & API > API keys.                                                                                                                                                                                                                             |

4. In **Administration > Connected tools**, pick a client, save each connection, then press **Sync now** to test it.
5. Turn on the daily schedule: store the service key in Vault and run `portal/phase-3-schedule.sql` (instructions in the file).

### What syncs

- **Ads:** the last 30 complete days, per campaign per day (spend, impressions, clicks, leads), re-synced daily so late conversions land. Older days are kept.
- **HubSpot:** all deals in the chosen pipeline (default pipeline unless set), with stage names and order, won/lost, amount and dates.
- **Brevo:** sent campaigns from the last 180 days, with delivery, opens, clicks, unsubscribes, bounces and complaints.
- The dashboard reads it all through `portal_channel_summary(client, from, to)`.

### Free plan limits

Every 30 minutes the schedule syncs up to 4 due connections, so each connection syncs about once a day. 20 clients with 4 tools each is about 80 function calls a day, well inside the free Edge Function quota.
