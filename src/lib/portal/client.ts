import { createClient } from '@supabase/supabase-js';
import {
  needsPortalPasswordSetup,
  parseSnapshot,
  parseWorkspace,
  resolvePortalConfig,
} from './model.ts';

const config = resolvePortalConfig(
  import.meta.env.PUBLIC_PORTAL_SUPABASE_URL,
  import.meta.env.PUBLIC_PORTAL_SUPABASE_PUBLISHABLE_KEY,
);
export const portalSessionKey = 'markevance-portal-session';
export const portalPasswordSetupKey = 'markevance-portal-password-setup';
// Capture intent before the SDK consumes the callback and clears its URL hash.
export const portalPasswordSetupRequested = needsPortalPasswordSetup(
  location.hash,
  location.search,
  sessionStorage.getItem(portalPasswordSetupKey),
);
if (portalPasswordSetupRequested)
  sessionStorage.setItem(portalPasswordSetupKey, 'pending');
export const portalClient = config
  ? createClient(config.url, config.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: window.sessionStorage,
        storageKey: portalSessionKey,
      },
    })
  : null;

// Persist only within this tab. The SDK handles token expiry and refresh.
// Customer authorization is enforced by database RLS on every request.
export async function loadClientWorkspace(periodDays: number) {
  if (!portalClient)
    throw new Error('The client portal is awaiting account setup.');
  const { data: identity, error: identityError } =
    await portalClient.auth.getUser();
  if (identityError || !identity.user)
    throw new Error('Please sign in to view your workspace.');
  const selectedClient = new URLSearchParams(location.search).get('client');
  if (
    selectedClient &&
    (!/^[0-9a-f-]{36}$/i.test(selectedClient) || !(await isPortalAdmin()))
  )
    throw new Error(
      'Administrator access is required to preview this workspace.',
    );
  const { data: membership, error: membershipError } = selectedClient
    ? { data: { client_id: selectedClient }, error: null }
    : await portalClient
        .from('portal_memberships')
        .select('client_id')
        .eq('user_id', identity.user.id)
        .limit(1)
        .maybeSingle();
  if (membershipError)
    throw new Error('We could not load your workspace. Please try again.');
  if (!membership)
    throw new Error(
      'Your account is awaiting workspace assignment. Please contact Markevance.',
    );
  const { data: workspace, error: workspaceError } = await portalClient
    .from('portal_clients')
    .select('id,name,website')
    .eq('id', membership.client_id)
    .single();
  if (workspaceError) throw new Error('Your workspace could not be loaded.');
  const { data: snapshot, error: snapshotError } = await portalClient
    .from('portal_snapshots')
    .select('snapshot')
    .eq('client_id', membership.client_id)
    .eq('period_days', periodDays)
    .maybeSingle();
  if (snapshotError)
    throw new Error('Your reporting data could not be loaded.');
  const [tasks, connections] = await Promise.all([
    readPortalRows<{
      id: string;
      title: string;
      category: string;
      status: 'planned' | 'active' | 'complete';
      due_date: string;
    }>((from, to) =>
      portalClient!
        .from('portal_tasks')
        .select('id,title,category,status,due_date')
        .eq('client_id', membership.client_id)
        .order('due_date')
        .order('id')
        .range(from, to),
    ),
    portalClient
      .from('portal_connections')
      .select('provider,status,last_synced_at,last_error')
      .eq('client_id', membership.client_id),
  ]);
  if (connections.error)
    throw new Error(
      'Your workspace updates could not be loaded. Please try again.',
    );
  const reporting = snapshot ? parseSnapshot(snapshot.snapshot) : null;
  if (reporting && reporting.periodDays !== periodDays)
    throw new Error('The reporting dates need review by your Markevance team.');
  return {
    workspace: parseWorkspace(workspace),
    snapshot: reporting,
    tasks: tasks.map((task) => ({
      id: task.id,
      title: task.title,
      category: task.category,
      status: task.status,
      dueDate: task.due_date,
    })),
    connections: connections.data,
  };
}

export async function isPortalAdmin(): Promise<boolean> {
  if (!portalClient) return false;
  const result = await portalClient.rpc('portal_is_admin');
  return !result.error && result.data === true;
}

export async function signOutPortal() {
  try {
    if (portalClient) await portalClient.auth.signOut({ scope: 'local' });
  } finally {
    for (const key of [
      portalSessionKey,
      portalPasswordSetupKey,
      `${portalSessionKey}-user`,
      `${portalSessionKey}-code-verifier`,
    ])
      sessionStorage.removeItem(key);
    location.replace('/client-portal/');
  }
}

export async function readPortalRows<T>(
  query: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const result = await query(offset, offset + 499);
    if (result.error)
      throw new Error(
        'Workspace data could not be loaded. Refresh and try again.',
      );
    rows.push(...((result.data ?? []) as T[]));
    if ((result.data?.length ?? 0) < 500) return rows;
  }
}
