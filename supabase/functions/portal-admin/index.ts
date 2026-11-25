// @ts-ignore Deno resolves pinned npm imports at deployment.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { syncGoogle, type GoogleCredentials } from './google.ts';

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
    return respond(503, { error: 'The admin service needs configuration.' });
  const authorization = request.headers.get('authorization') ?? '';
  if (!authorization.startsWith('Bearer '))
    return respond(401, { error: 'Please sign in.' });
  try {
    // Server keys are used only after verifying an administrator or the trusted scheduler.
    const scheduled = authorization === `Bearer ${serverKey}`;
    let actor = '';
    if (!scheduled) {
      const userClient = createClient(url, publicKey, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const identity = await userClient.auth.getUser();
      if (identity.error || !identity.data.user)
        return respond(401, { error: 'Please sign in again.' });
      const admin = await userClient.rpc('portal_is_admin');
      if (admin.error || admin.data !== true)
        return respond(403, { error: 'Administrator access is required.' });
      actor = identity.data.user.id;
    }
    const raw = await request.text();
    if (raw.length > 12000)
      return respond(413, { error: 'Request too large.' });
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return respond(400, { error: 'Invalid request.' });
    const server = createClient(url, serverKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    let credentials: GoogleCredentials | null = null;
    try {
      const parsed = JSON.parse(
        Deno.env.get('PORTAL_GOOGLE_SERVICE_ACCOUNT') ?? 'null',
      );
      if (parsed?.client_email && parsed?.private_key) credentials = parsed;
    } catch {
      /* Report missing credentials without exposing secret contents. */
    }
    if (scheduled && body.action !== 'sync_due')
      return respond(403, {
        error: 'Scheduled requests may only sync reporting.',
      });
    if (body.action === 'status')
      return respond(200, {
        googleReady: Boolean(credentials),
        serviceEmail: credentials?.client_email ?? null,
      });

    if (body.action === 'invite') {
      if (
        typeof body.email !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) ||
        body.email.length > 254 ||
        !isUUID(body.clientId)
      )
        return respond(400, { error: 'Check the email and workspace.' });
      const email = body.email.trim().toLowerCase();
      const prepared = await server.rpc('portal_prepare_invitation', {
        p_actor: actor,
        p_client_id: body.clientId,
        p_email: email,
      });
      if (prepared.error)
        return respond(409, {
          error:
            'Invitation unavailable. Check the client and wait two minutes before retrying.',
        });
      if (prepared.data.assigned)
        return respond(200, {
          message:
            'Existing account assigned. The customer can sign in or request a password link.',
        });
      const result = await server.auth.admin.inviteUserByEmail(email, {
        redirectTo: 'https://markevance.com/client-portal/',
      });
      const userId = result.data?.user?.id ?? null;
      const message = result.error
        ? 'Email could not be sent. Check Supabase email delivery and retry.'
        : 'Invitation sent. Workspace access assigned.';
      const saved = await server.rpc('portal_finish_invitation', {
        p_request_id: prepared.data.request_id,
        p_user_id: userId,
        p_message: message,
      });
      if (saved.error)
        return respond(503, {
          error:
            'Invitation processing is incomplete. Retry to finish assigning this account.',
        });
      if (result.error)
        return respond(result.error.status === 429 ? 429 : 502, {
          error: message,
        });
      return respond(200, { message });
    }
    if (!['sync', 'sync_due'].includes(body.action))
      return respond(400, { error: 'Unknown action.' });
    if (!credentials)
      return respond(409, {
        error: 'Google reporting credentials still need setup in Supabase.',
      });
    if (body.action === 'sync_due' && !scheduled)
      return respond(403, { error: 'Scheduler authorization required.' });
    let targets: { client_id: string; provider: string }[] = [];
    if (body.action === 'sync') {
      if (
        !isUUID(body.clientId) ||
        !['ga4', 'search_console'].includes(body.provider)
      )
        return respond(400, { error: 'Choose a reporting source.' });
      targets = [{ client_id: body.clientId, provider: body.provider }];
    } else {
      const sources = await server
        .from('portal_connections')
        .select('client_id,provider')
        .or(
          `last_attempted_at.is.null,last_attempted_at.lt.${new Date(Date.now() - 6 * 3600000).toISOString()}`,
        )
        .order('last_attempted_at', { nullsFirst: true })
        .order('client_id')
        .order('provider')
        .limit(4);
      if (sources.error)
        return respond(503, {
          error: 'Reporting sources could not be loaded.',
        });
      targets = sources.data ?? [];
    }
    const googleCredentials = credentials;
    const results = await Promise.all(
      targets.map(async (target) => {
        const claimed = await server.rpc('portal_claim_sync', {
          p_client_id: target.client_id,
          p_provider: target.provider,
        });
        if (claimed.error || !claimed.data) {
          return {
            provider: target.provider,
            success: false,
            message: 'A sync is already running or the source is unavailable.',
          };
        }
        const connection = claimed.data;
        try {
          const reports = await syncGoogle(
            target.provider,
            connection.property_id,
            googleCredentials,
          );
          const published = await server.rpc('portal_publish_sync', {
            p_client_id: target.client_id,
            p_provider: target.provider,
            p_token: connection.sync_token,
            p_reports: reports,
            p_error: null,
          });
          if (published.error || !published.data)
            throw new Error('Publishing unavailable.');
          return {
            provider: target.provider,
            success: true,
            message: 'Reporting updated for 7, 28 and 90 days.',
          };
        } catch {
          const message =
            'Sync failed. Check Google API access, the property ID and service-account permissions. The previous report is retained.';
          await server.rpc('portal_publish_sync', {
            p_client_id: target.client_id,
            p_provider: target.provider,
            p_token: connection.sync_token,
            p_reports: [],
            p_error: message,
          });
          return { provider: target.provider, success: false, message };
        }
      }),
    );
    return respond(200, { results });
  } catch {
    return respond(400, {
      error:
        'The request could not be completed. Check your details and try again.',
    });
  }
});

function isUUID(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}
