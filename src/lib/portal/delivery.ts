import { portalClient, readPortalRows } from './client.ts';

// Delivery data from portal/phase-1-2.sql. Every read goes through row-level
// security; every client action is a database function that re-checks the
// caller, validates input and rate-limits. Nothing here trusts the browser.

export type MemberRole = 'admin' | 'viewer' | 'staff';
export type MeetingOutcome = 'attended' | 'no_show' | 'opportunity' | 'not_fit';

export interface MonthlyMetric {
  month: string;
  leads: number;
  qualified: number;
  booked: number;
  attended: number;
  opportunities: number;
  adSpend: number | null;
  currency: string;
  notes: string | null;
}
export interface Meeting {
  id: string;
  accountName: string;
  accountDetails: string | null;
  contactName: string;
  contactRole: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  source: string | null;
  whyNow: string | null;
  need: string | null;
  budget: string | null;
  authority: string | null;
  timeline: string | null;
  context: string | null;
  scheduledAt: string;
  meetingLink: string | null;
  clientOwner: string | null;
  status: string;
  outcomeNote: string | null;
}
export interface OnboardingItem {
  id: string;
  label: string;
  detail: string | null;
  owner: 'client' | 'markevance';
  helpUrl: string | null;
  done: boolean;
}
export interface Approval {
  id: string;
  kind: string;
  title: string;
  description: string | null;
  previewUrl: string | null;
  filePath: string | null;
  status: 'pending' | 'approved' | 'changes_requested' | 'withdrawn';
  dueOn: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
}
export interface ClientRequest {
  id: string;
  title: string;
  body: string | null;
  priority: 'low' | 'normal' | 'high';
  status: 'open' | 'in_progress' | 'waiting_on_client' | 'done' | 'closed';
  createdAt: string;
}
export interface Comment {
  id: string;
  subjectType: 'approval' | 'request';
  subjectId: string;
  body: string;
  mine: boolean;
  createdAt: string;
}
export interface Report {
  id: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  whatHappened: string | null;
  whyItHappened: string | null;
  whatWeLearned: string | null;
  whatChanges: string | null;
  needsFromClient: string | null;
  filePath: string | null;
}
export interface PortalDocument {
  id: string;
  kind: string;
  title: string;
  filePath: string;
  createdAt: string;
}
export interface Definitions {
  version: number;
  icp: string | null;
  lead: string | null;
  qualified: string | null;
  meeting: string | null;
  opportunity: string | null;
  agreedOn: string | null;
  agreedByName: string | null;
}
export interface DeliveryData {
  available: boolean;
  role: MemberRole;
  metrics: MonthlyMetric[];
  meetings: Meeting[];
  onboarding: OnboardingItem[];
  approvals: Approval[];
  requests: ClientRequest[];
  comments: Comment[];
  reports: Report[];
  documents: PortalDocument[];
  definitions: Definitions | null;
}

export const emptyDelivery = (available = false): DeliveryData => ({
  available,
  role: 'viewer',
  metrics: [],
  meetings: [],
  onboarding: [],
  approvals: [],
  requests: [],
  comments: [],
  reports: [],
  documents: [],
  definitions: null,
});

type Row = Record<string, unknown>;
const str = (value: unknown) => (typeof value === 'string' ? value : null);
const num = (value: unknown) => {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : 0;
};
const req = (value: unknown, label: string) => {
  if (typeof value !== 'string' || !value)
    throw new Error(`Workspace data is incomplete (${label}).`);
  return value;
};
// Links from the database are shown only when they are plain https URLs.
export function safeHttps(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
) {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function parseMetric(row: Row): MonthlyMetric {
  return {
    month: req(row.month, 'month'),
    leads: num(row.leads),
    qualified: num(row.qualified),
    booked: num(row.booked),
    attended: num(row.attended),
    opportunities: num(row.opportunities),
    adSpend: row.ad_spend == null ? null : num(row.ad_spend),
    currency: str(row.currency) ?? 'NPR',
    notes: str(row.notes),
  };
}
export function parseMeeting(row: Row): Meeting {
  return {
    id: req(row.id, 'meeting'),
    accountName: req(row.account_name, 'account'),
    accountDetails: str(row.account_details),
    contactName: req(row.contact_name, 'contact'),
    contactRole: str(row.contact_role),
    contactEmail: str(row.contact_email),
    contactPhone: str(row.contact_phone),
    source: str(row.source),
    whyNow: str(row.why_now),
    need: str(row.need),
    budget: str(row.budget),
    authority: str(row.authority),
    timeline: str(row.timeline),
    context: str(row.context),
    scheduledAt: req(row.scheduled_at, 'meeting time'),
    meetingLink: safeHttps(row.meeting_link),
    clientOwner: str(row.client_owner),
    status: req(row.status, 'meeting status'),
    outcomeNote: str(row.outcome_note),
  };
}
export function parseApproval(row: Row): Approval {
  return {
    id: req(row.id, 'approval'),
    kind: str(row.kind) ?? 'other',
    title: req(row.title, 'approval title'),
    description: str(row.description),
    previewUrl: safeHttps(row.preview_url),
    filePath: str(row.file_path),
    status: oneOf(
      row.status,
      ['pending', 'approved', 'changes_requested', 'withdrawn'] as const,
      'pending',
    ),
    dueOn: str(row.due_on),
    decisionNote: str(row.decision_note),
    decidedAt: str(row.decided_at),
  };
}

function missingBackend(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    error.code === '42703' ||
    /does not exist|schema cache/i.test(error.message ?? '')
  );
}
function fail(): never {
  throw new Error('Workspace data could not be loaded. Refresh and try again.');
}

export async function loadDelivery(clientId: string): Promise<DeliveryData> {
  const db = portalClient;
  if (!db) return emptyDelivery();
  const { data: identity } = await db.auth.getUser();
  const userId = identity.user?.id;
  // Probe once: before phase 1-2 is applied the tables do not exist, and the
  // rest of the workspace should keep working.
  const probe = await db
    .from('portal_onboarding_items')
    .select('id,label,detail,owner,help_url,done,position')
    .eq('client_id', clientId)
    .order('position');
  if (missingBackend(probe.error)) return emptyDelivery(false);
  if (probe.error) fail();

  const membership = await db
    .from('portal_memberships')
    .select('role')
    .eq('client_id', clientId)
    .eq('user_id', userId ?? '')
    .maybeSingle();
  const role: MemberRole =
    membership.data?.role === 'admin'
      ? 'admin'
      : membership.data?.role === 'viewer'
        ? 'viewer'
        : 'staff';

  const [
    metrics,
    meetings,
    approvals,
    requests,
    comments,
    reports,
    documents,
    definitions,
  ] = await Promise.all([
    db
      .from('portal_monthly_metrics')
      .select(
        'month,leads,qualified,booked,attended,opportunities,ad_spend,currency,notes',
      )
      .eq('client_id', clientId)
      .eq('published', true)
      .order('month', { ascending: false })
      .limit(12),
    db
      .from('portal_meetings')
      .select(
        'id,account_name,account_details,contact_name,contact_role,contact_email,contact_phone,source,why_now,need,budget,authority,timeline,context,scheduled_at,meeting_link,client_owner,status,outcome_note',
      )
      .eq('client_id', clientId)
      .eq('published', true)
      .order('scheduled_at', { ascending: false })
      .limit(100),
    db
      .from('portal_approvals')
      .select(
        'id,kind,title,description,preview_url,file_path,status,due_on,decision_note,decided_at',
      )
      .eq('client_id', clientId)
      .neq('status', 'withdrawn')
      .order('created_at', { ascending: false })
      .limit(100),
    db
      .from('portal_requests')
      .select('id,title,body,priority,status,created_at')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
      .limit(100),
    readPortalRows<Row>((from, to) =>
      db
        .from('portal_comments')
        .select('id,subject_type,subject_id,author_id,body,created_at')
        .eq('client_id', clientId)
        .order('created_at')
        .range(from, to),
    ),
    db
      .from('portal_reports')
      .select(
        'id,title,period_start,period_end,what_happened,why_it_happened,what_we_learned,what_changes,needs_from_client,file_path',
      )
      .eq('client_id', clientId)
      .eq('published', true)
      .order('period_end', { ascending: false })
      .limit(24),
    db
      .from('portal_documents')
      .select('id,kind,title,file_path,created_at')
      .eq('client_id', clientId)
      .eq('visible_to_client', true)
      .order('created_at', { ascending: false })
      .limit(100),
    db
      .from('portal_definitions')
      .select(
        'version,icp,lead_definition,qualified_definition,meeting_definition,opportunity_definition,agreed_on,agreed_by_name',
      )
      .eq('client_id', clientId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  for (const result of [
    metrics,
    meetings,
    approvals,
    requests,
    reports,
    documents,
    definitions,
  ])
    if (result.error) fail();

  const def = definitions.data as Row | null;
  return {
    available: true,
    role,
    metrics: (metrics.data ?? []).map(parseMetric),
    meetings: (meetings.data ?? []).map(parseMeeting),
    onboarding: (probe.data ?? []).map((row) => ({
      id: req(row.id, 'checklist'),
      label: req(row.label, 'checklist label'),
      detail: str(row.detail),
      owner: row.owner === 'client' ? 'client' : 'markevance',
      helpUrl: safeHttps(row.help_url),
      done: row.done === true,
    })),
    approvals: (approvals.data ?? []).map(parseApproval),
    requests: (requests.data ?? []).map((row) => ({
      id: req(row.id, 'request'),
      title: req(row.title, 'request title'),
      body: str(row.body),
      priority: oneOf(
        row.priority,
        ['low', 'normal', 'high'] as const,
        'normal',
      ),
      status: oneOf(
        row.status,
        ['open', 'in_progress', 'waiting_on_client', 'done', 'closed'] as const,
        'open',
      ),
      createdAt: req(row.created_at, 'request date'),
    })),
    comments: comments.map((row) => ({
      id: req(row.id, 'comment'),
      subjectType: row.subject_type === 'approval' ? 'approval' : 'request',
      subjectId: req(row.subject_id, 'comment subject'),
      body: req(row.body, 'comment'),
      mine: Boolean(userId) && row.author_id === userId,
      createdAt: req(row.created_at, 'comment date'),
    })),
    reports: (reports.data ?? []).map((row) => ({
      id: req(row.id, 'report'),
      title: req(row.title, 'report title'),
      periodStart: req(row.period_start, 'report start'),
      periodEnd: req(row.period_end, 'report end'),
      whatHappened: str(row.what_happened),
      whyItHappened: str(row.why_it_happened),
      whatWeLearned: str(row.what_we_learned),
      whatChanges: str(row.what_changes),
      needsFromClient: str(row.needs_from_client),
      filePath: str(row.file_path),
    })),
    documents: (documents.data ?? []).map((row) => ({
      id: req(row.id, 'document'),
      kind: str(row.kind) ?? 'other',
      title: req(row.title, 'document title'),
      filePath: req(row.file_path, 'document file'),
      createdAt: req(row.created_at, 'document date'),
    })),
    definitions: def
      ? {
          version: num(def.version),
          icp: str(def.icp),
          lead: str(def.lead_definition),
          qualified: str(def.qualified_definition),
          meeting: str(def.meeting_definition),
          opportunity: str(def.opportunity_definition),
          agreedOn: str(def.agreed_on),
          agreedByName: str(def.agreed_by_name),
        }
      : null,
  };
}

// Database messages from portal functions are written for people; anything
// else becomes a generic message so internal details never reach the page.
async function call(fn: string, args: Record<string, unknown>) {
  if (!portalClient) throw new Error('The client portal is awaiting setup.');
  const { data, error } = await portalClient.rpc(fn, args);
  if (error) {
    const friendly = error.code === 'P0001' && error.message.length < 200;
    throw new Error(
      friendly
        ? error.message
        : 'That change could not be saved. Refresh and try again.',
    );
  }
  return data;
}

export const deliveryActions = {
  recordOutcome: (meetingId: string, status: MeetingOutcome, note: string) =>
    call('portal_record_meeting_outcome', {
      p_meeting_id: meetingId,
      p_status: status,
      p_note: note || null,
    }),
  setOnboardingDone: (itemId: string, done: boolean) =>
    call('portal_set_onboarding_done', { p_item_id: itemId, p_done: done }),
  decideApproval: (
    approvalId: string,
    decision: 'approved' | 'changes_requested',
    note: string,
  ) =>
    call('portal_decide_approval', {
      p_approval_id: approvalId,
      p_decision: decision,
      p_note: note || null,
    }),
  createRequest: (
    clientId: string,
    title: string,
    body: string,
    priority: string,
  ) =>
    call('portal_create_request', {
      p_client_id: clientId,
      p_title: title,
      p_body: body,
      p_priority: priority,
    }),
  closeRequest: (requestId: string) =>
    call('portal_close_request', { p_request_id: requestId }),
  addComment: (
    subjectType: 'approval' | 'request',
    subjectId: string,
    body: string,
  ) =>
    call('portal_add_comment', {
      p_subject_type: subjectType,
      p_subject_id: subjectId,
      p_body: body,
    }),
  // Short-lived link; storage policies decide whether this user may read the file.
  async fileUrl(path: string): Promise<string> {
    if (!portalClient) throw new Error('The client portal is awaiting setup.');
    const { data, error } = await portalClient.storage
      .from('portal-files')
      .createSignedUrl(path, 60, { download: true });
    if (error || !data?.signedUrl)
      throw new Error('This file is not available.');
    return data.signedUrl;
  },
};
