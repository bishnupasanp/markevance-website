// @ts-ignore Deno resolves pinned npm imports at deployment.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import {
  runSync,
  safeMessage,
  type Provider,
  type SyncEnv,
} from './providers.ts';

// Syncs Meta Ads, Google Ads, HubSpot and Brevo into the portal tables.
// Callers: the scheduler (service key, action "sync_due") or a signed-in
// portal owner (actions "sync" and "status"). Like portal-admin, the gateway
// JWT check is off because this function verifies the caller itself.
declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
};
const origins = new Set([
  'https://markevance.com',
  'http://127.0.0.1:4321',
  'http://127.0.0.1:4322',
]);
const url = Deno.env.get('SUPABASE_URL')!;
const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const providers: Provider[] = ['meta_ads', 'google_ads', 'hubspot', 'brevo'];
const env: SyncEnv = {
  metaToken: Deno.env.get('PORTAL_META_TOKEN'),
  metaVersion: Deno.env.get('PORTAL_META_API_VERSION'),
  googleDeveloperToken: Deno.env.get('PORTAL_GOOGLE_ADS_DEVELOPER_TOKEN'),
  googleClientId: Deno.env.get('PORTAL_GOOGLE_ADS_CLIENT_ID'),
  googleClientSecret: Deno.env.get('PORTAL_GOOGLE_ADS_CLIENT_SECRET'),
  googleRefreshToken: Deno.env.get('PORTAL_GOOGLE_ADS_REFRESH_TOKEN'),
  googleLoginCustomerId: Deno.env.get('PORTAL_GOOGLE_ADS_LOGIN_CUSTOMER_ID'),
  googleVersion: Deno.env.get('PORTAL_GOOGLE_ADS_API_VERSION'),
};

// deno-lint-ignore no-explicit-any
async function syncOne(server: any, clientId: string, provider: Provider) {
  const claim = await server.rpc('portal_claim_integration', {
    p_client_id: clientId,
    p_provider: provider,
  });
  if (claim.error)
    return {
      clientId,
      provider,
      ok: false,
      message: 'Already syncing or unavailable.',
    };
  const job = claim.data as {
    token: string;
    account_ref: string;
    settings: Record<string, unknown>;
    secret: string | null;
  };
  let payload: unknown = null;
  let failure: string | null = null;
  try {
    payload = await runSync(
      {
        provider,
        accountRef: job.account_ref,
        settings: job.settings ?? {},
        secret: job.secret,
      },
      env,
    );
  } catch (error) {
    failure = safeMessage(error);
  }
  let published = await server.rpc('portal_publish_integration', {
    p_client_id: clientId,
    p_provider: provider,
    p_token: job.token,
    p_payload: payload,
    p_error: failure,
  });
  if (published.error && !failure) {
    // The database rejected the data (it failed a check); keep the old data and say so.
    failure = 'The provider sent data the portal could not accept.';
    published = await server.rpc('portal_publish_integration', {
      p_client_id: clientId,
      p_provider: provider,
      p_token: job.token,
      p_payload: null,
      p_error: failure,
    });
  }
  return {
    clientId,
    provider,
    ok: !failure && !published.error,
    message: failure ?? 'Synced.',
  };
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (origin && origins.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Headers'] =
      'authorization, apikey, content-type, x-client-info';
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
  }
  const respond = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers });
  if (origin && !origins.has(origin))
    return respond(403, { error: 'This website origin is not allowed.' });
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return respond(405, { error: 'Use POST.' });
  if (!url || !serverKey || !publicKey)
    return respond(503, { error: 'The sync service needs configuration.' });
  const authorization = request.headers.get('authorization') ?? '';
  if (!authorization.startsWith('Bearer '))
    return respond(401, { error: 'Please sign in.' });
  try {
    const scheduled = authorization === `Bearer ${serverKey}`;
    if (!scheduled) {
      const user = createClient(url, publicKey, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const identity = await user.auth.getUser();
      if (identity.error || !identity.data.user)
        return respond(401, { error: 'Please sign in again.' });
      const admin = await user.rpc('portal_is_admin');
      if (admin.error || admin.data !== true)
        return respond(403, { error: 'Administrator access is required.' });
    }
    const raw = await request.text();
    if (raw.length > 2000) return respond(413, { error: 'Request too large.' });
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return respond(400, { error: 'Invalid request.' });
    const server = createClient(url, serverKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (body.action === 'sync_due') {
      if (!scheduled)
        return respond(403, { error: 'Only the scheduler runs due syncs.' });
      const due = await server.rpc('portal_due_integrations', { p_limit: 4 });
      if (due.error)
        return respond(500, { error: 'Could not list due syncs.' });
      const results = [];
      for (const row of due.data as { client_id: string; provider: Provider }[])
        results.push(await syncOne(server, row.client_id, row.provider));
      return respond(200, { results });
    }
    if (scheduled)
      return respond(403, {
        error: 'Scheduled requests may only run due syncs.',
      });
    if (body.action === 'status') {
      return respond(200, {
        meta: Boolean(env.metaToken),
        google: Boolean(
          env.googleDeveloperToken &&
          env.googleClientId &&
          env.googleClientSecret &&
          env.googleRefreshToken,
        ),
      });
    }
    if (body.action === 'sync') {
      if (
        typeof body.client_id !== 'string' ||
        !/^[0-9a-f-]{36}$/i.test(body.client_id) ||
        !providers.includes(body.provider)
      )
        return respond(400, { error: 'Choose a client and a connection.' });
      return respond(200, await syncOne(server, body.client_id, body.provider));
    }
    return respond(400, { error: 'Unknown action.' });
  } catch {
    return respond(500, {
      error: 'The sync service could not complete this request.',
    });
  }
});
