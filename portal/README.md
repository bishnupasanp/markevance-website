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
