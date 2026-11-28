// Provider adapters for the portal-sync Edge Function. No Deno APIs here, so
// Node unit tests import this file directly (tests/portal-sync.test.ts).
// Each adapter fetches from the provider and returns rows in the shape that
// portal_publish_integration() accepts. Every value is validated; anything
// unexpected throws, and the database keeps the previous data.

export type Provider = 'meta_ads' | 'google_ads' | 'hubspot' | 'brevo';
export interface SyncJob {
  provider: Provider;
  accountRef: string;
  settings: Record<string, unknown>;
  secret: string | null;
}
export interface SyncEnv {
  metaToken?: string;
  metaVersion?: string;
  googleDeveloperToken?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  googleRefreshToken?: string;
  googleLoginCustomerId?: string;
  googleVersion?: string;
}
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface AdRow {
  day: string;
  campaign_id: string;
  campaign_name: string;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  currency: string;
}
export interface EmailRow {
  campaign_id: string;
  name: string;
  sent_at: string | null;
  sent: number;
  delivered: number;
  unique_opens: number;
  unique_clicks: number;
  unsubscribes: number;
  hard_bounces: number;
  complaints: number;
}
export interface DealRow {
  deal_id: string;
  name: string;
  stage_id: string;
  stage_label: string;
  stage_order: number;
  is_closed: boolean;
  is_won: boolean;
  amount: number | null;
  currency: string | null;
  close_date: string | null;
  created_on: string | null;
}

// --- shared helpers -------------------------------------------------------------

export class SyncError extends Error {}

const MAX_ROWS = 20000;

export function count(value: unknown, label: string): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 1e12)
    throw new SyncError(`Invalid ${label} from the provider.`);
  return n;
}
const whole = (value: unknown, label: string) =>
  Math.round(count(value ?? 0, label));
const money = (value: unknown, label: string) =>
  Math.round(count(value ?? 0, label) * 100) / 100;
function text(value: unknown, label: string, max = 255): string {
  if (typeof value !== 'string' && typeof value !== 'number')
    throw new SyncError(`Missing ${label} from the provider.`);
  const out = String(value).trim();
  if (!out) throw new SyncError(`Missing ${label} from the provider.`);
  return out.slice(0, max);
}
function isoDay(value: unknown, label: string): string {
  const out = text(value, label, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out) || Number.isNaN(Date.parse(out)))
    throw new SyncError(`Invalid ${label} from the provider.`);
  return out;
}
function currency(value: unknown): string {
  const out = typeof value === 'string' ? value.toUpperCase() : '';
  if (!/^[A-Z]{3}$/.test(out))
    throw new SyncError('Invalid currency from the provider.');
  return out;
}
function dayOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

// The last 30 complete days (UTC), re-synced daily so late conversions land.
export function syncWindow(now = new Date(), days = 30) {
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1),
  );
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

// Requests never put credentials in error messages, and time out after 25 s.
async function getJson(
  fetchFn: Fetch,
  url: string,
  init: RequestInit,
  label: string,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  let response: Response;
  try {
    response = await fetchFn(url, { ...init, signal: controller.signal });
  } catch {
    throw new SyncError(`${label} could not be reached.`);
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 401 || response.status === 403)
    throw new SyncError(
      `${label} refused access. Check the connection permissions.`,
    );
  if (response.status === 429)
    throw new SyncError(`${label} is rate limiting requests. Try later.`);
  if (!response.ok)
    throw new SyncError(`${label} returned an error (${response.status}).`);
  try {
    return await response.json();
  } catch {
    throw new SyncError(`${label} returned an unreadable response.`);
  }
}
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

// --- Meta Ads ---------------------------------------------------------------------

// Lead counts: on-platform lead forms report "lead"; some accounts only have
// the grouped onsite or pixel lead actions. Use the first that is present.
const metaLeadActions = [
  'lead',
  'onsite_conversion.lead_grouped',
  'offsite_conversion.fb_pixel_lead',
];
export function metaLeads(actions: unknown): number {
  const list = arr(actions).map(obj);
  for (const type of metaLeadActions) {
    const match = list.find((a) => a.action_type === type);
    if (match) return whole(match.value, 'lead count');
  }
  return 0;
}
export function normalizeMeta(
  rows: unknown[],
  accountCurrency: string,
): AdRow[] {
  const cur = currency(accountCurrency);
  return rows.map((raw) => {
    const r = obj(raw);
    return {
      day: isoDay(r.date_start, 'date'),
      campaign_id: text(r.campaign_id, 'campaign ID', 64),
      campaign_name: text(r.campaign_name ?? r.campaign_id, 'campaign name'),
      spend: money(r.spend, 'spend'),
      impressions: whole(r.impressions, 'impressions'),
      clicks: whole(r.clicks, 'clicks'),
      leads: metaLeads(r.actions),
      currency: cur,
    };
  });
}
async function syncMeta(job: SyncJob, env: SyncEnv, fetchFn: Fetch, now: Date) {
  if (!env.metaToken) throw new SyncError('Meta Ads is not set up yet.');
  if (!/^act_\d{5,20}$/.test(job.accountRef))
    throw new SyncError('Invalid Meta ad account.');
  const version = /^v\d{2}\.0$/.test(env.metaVersion ?? '')
    ? env.metaVersion
    : 'v27.0';
  const base = `https://graph.facebook.com/${version}/${job.accountRef}`;
  const auth = { headers: { Authorization: `Bearer ${env.metaToken}` } };
  const account = obj(
    await getJson(fetchFn, `${base}?fields=currency`, auth, 'Meta Ads'),
  );
  const window = syncWindow(now);
  const params = new URLSearchParams({
    level: 'campaign',
    time_increment: '1',
    fields:
      'campaign_id,campaign_name,spend,impressions,clicks,actions,date_start',
    time_range: JSON.stringify({ since: window.from, until: window.to }),
    limit: '500',
  });
  let url: string | null = `${base}/insights?${params}`;
  const rows: unknown[] = [];
  for (let page = 0; url && page < 40; page++) {
    const body = obj(await getJson(fetchFn, url, auth, 'Meta Ads'));
    rows.push(...arr(body.data));
    if (rows.length > MAX_ROWS)
      throw new SyncError('Meta Ads returned too many rows.');
    const next = obj(body.paging).next;
    // Follow only Meta's own paging links.
    url =
      typeof next === 'string' && next.startsWith('https://graph.facebook.com/')
        ? next
        : null;
  }
  return {
    ...window,
    rows: normalizeMeta(rows, String(account.currency ?? '')),
  };
}

// --- Google Ads -------------------------------------------------------------------

export function normalizeGoogle(batches: unknown[]): AdRow[] {
  const rows: AdRow[] = [];
  for (const batch of batches) {
    for (const raw of arr(obj(batch).results)) {
      const r = obj(raw);
      const campaign = obj(r.campaign);
      const metrics = obj(r.metrics);
      rows.push({
        day: isoDay(obj(r.segments).date, 'date'),
        campaign_id: text(campaign.id, 'campaign ID', 64),
        campaign_name: text(campaign.name ?? campaign.id, 'campaign name'),
        // Google reports cost in micros of the account currency.
        spend:
          Math.round(count(metrics.costMicros ?? 0, 'cost') / 10_000) / 100,
        impressions: whole(metrics.impressions, 'impressions'),
        clicks: whole(metrics.clicks, 'clicks'),
        leads: whole(metrics.conversions, 'conversions'),
        currency: currency(obj(r.customer).currencyCode),
      });
      if (rows.length > MAX_ROWS)
        throw new SyncError('Google Ads returned too many rows.');
    }
  }
  return rows;
}
async function syncGoogleAds(
  job: SyncJob,
  env: SyncEnv,
  fetchFn: Fetch,
  now: Date,
) {
  const {
    googleDeveloperToken,
    googleClientId,
    googleClientSecret,
    googleRefreshToken,
  } = env;
  if (
    !googleDeveloperToken ||
    !googleClientId ||
    !googleClientSecret ||
    !googleRefreshToken
  )
    throw new SyncError('Google Ads is not set up yet.');
  if (!/^\d{10}$/.test(job.accountRef))
    throw new SyncError('Invalid Google Ads customer ID.');
  const token = obj(
    await getJson(
      fetchFn,
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: googleClientId,
          client_secret: googleClientSecret,
          refresh_token: googleRefreshToken,
        }).toString(),
      },
      'Google sign-in',
    ),
  );
  if (typeof token.access_token !== 'string')
    throw new SyncError('Google sign-in did not return an access token.');
  const version = /^v\d{2}$/.test(env.googleVersion ?? '')
    ? env.googleVersion
    : 'v26';
  const window = syncWindow(now);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token.access_token}`,
    'developer-token': googleDeveloperToken,
    'Content-Type': 'application/json',
  };
  const login = (env.googleLoginCustomerId ?? '').replaceAll('-', '');
  if (/^\d{10}$/.test(login)) headers['login-customer-id'] = login;
  const query =
    'SELECT segments.date, campaign.id, campaign.name, customer.currency_code, ' +
    'metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions ' +
    `FROM campaign WHERE segments.date BETWEEN '${window.from}' AND '${window.to}'`;
  const batches = arr(
    await getJson(
      fetchFn,
      `https://googleads.googleapis.com/${version}/customers/${job.accountRef}/googleAds:searchStream`,
      { method: 'POST', headers, body: JSON.stringify({ query }) },
      'Google Ads',
    ),
  );
  return { ...window, rows: normalizeGoogle(batches) };
}

// --- HubSpot ---------------------------------------------------------------------------

interface Stage {
  label: string;
  order: number;
  closed: boolean;
  won: boolean;
}
export function hubspotStages(
  pipelines: unknown,
  pipelineId: string,
): Map<string, Stage> {
  const pipeline = arr(obj(pipelines).results)
    .map(obj)
    .find((p) => p.id === pipelineId);
  if (!pipeline) throw new SyncError('That HubSpot pipeline was not found.');
  return new Map(
    arr(pipeline.stages)
      .map(obj)
      .map((s) => {
        const meta = obj(s.metadata);
        const probability = Number(meta.probability);
        const closed = String(meta.isClosed) === 'true';
        return [
          text(s.id, 'stage ID', 120),
          {
            label: text(s.label, 'stage name', 120),
            order: whole(s.displayOrder ?? 0, 'stage order'),
            closed,
            won: closed && probability === 1,
          },
        ];
      }),
  );
}
export function normalizeHubspot(
  deals: unknown[],
  stages: Map<string, Stage>,
): DealRow[] {
  return deals.flatMap((raw) => {
    const d = obj(raw);
    const p = obj(d.properties);
    const stage = stages.get(String(p.dealstage ?? ''));
    if (!stage) return [];
    const amount =
      p.amount === null || p.amount === undefined || p.amount === ''
        ? null
        : money(p.amount, 'deal amount');
    const cur =
      typeof p.deal_currency_code === 'string' &&
      /^[A-Za-z]{3}$/.test(p.deal_currency_code)
        ? p.deal_currency_code.toUpperCase()
        : null;
    return [
      {
        deal_id: text(d.id, 'deal ID', 64),
        name: text(p.dealname ?? `Deal ${d.id}`, 'deal name'),
        stage_id: String(p.dealstage),
        stage_label: stage.label,
        stage_order: stage.order,
        is_closed: stage.closed,
        is_won: stage.won,
        amount,
        currency: cur,
        close_date: dayOrNull(p.closedate),
        created_on: dayOrNull(p.createdate),
      },
    ];
  });
}
async function syncHubspot(job: SyncJob, fetchFn: Fetch) {
  if (!job.secret) throw new SyncError('The HubSpot access token is missing.');
  const pipelineId =
    typeof job.settings.pipeline_id === 'string'
      ? job.settings.pipeline_id
      : 'default';
  const headers = {
    Authorization: `Bearer ${job.secret}`,
    'Content-Type': 'application/json',
  };
  const stages = hubspotStages(
    await getJson(
      fetchFn,
      'https://api.hubapi.com/crm/v3/pipelines/deals',
      { headers },
      'HubSpot',
    ),
    pipelineId,
  );
  const deals: unknown[] = [];
  let after: string | undefined;
  for (let page = 0; page < 20; page++) {
    const body = obj(
      await getJson(
        fetchFn,
        'https://api.hubapi.com/crm/v3/objects/deals/search',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            filterGroups: [
              {
                filters: [
                  {
                    propertyName: 'pipeline',
                    operator: 'EQ',
                    value: pipelineId,
                  },
                ],
              },
            ],
            properties: [
              'dealname',
              'amount',
              'closedate',
              'dealstage',
              'pipeline',
              'createdate',
              'deal_currency_code',
            ],
            limit: 100,
            ...(after ? { after } : {}),
          }),
        },
        'HubSpot',
      ),
    );
    deals.push(...arr(body.results));
    const next = obj(obj(body.paging).next).after;
    if (typeof next !== 'string' || !next) break;
    after = next;
  }
  return { rows: normalizeHubspot(deals, stages) };
}

// --- Brevo -----------------------------------------------------------------------------

export function normalizeBrevo(campaigns: unknown[]): EmailRow[] {
  return campaigns.map((raw) => {
    const c = obj(raw);
    const g = obj(obj(c.statistics).globalStats);
    return {
      campaign_id: text(c.id, 'campaign ID', 64),
      name: text(c.name ?? `Campaign ${c.id}`, 'campaign name'),
      sent_at:
        typeof c.sentDate === 'string' && !Number.isNaN(Date.parse(c.sentDate))
          ? new Date(c.sentDate).toISOString()
          : null,
      sent: whole(g.sent, 'sent'),
      delivered: whole(g.delivered, 'delivered'),
      unique_opens: whole(g.uniqueViews ?? g.viewed, 'opens'),
      unique_clicks: whole(g.uniqueClicks ?? g.clickers, 'clicks'),
      unsubscribes: whole(g.unsubscriptions, 'unsubscribes'),
      hard_bounces: whole(g.hardBounces, 'bounces'),
      complaints: whole(g.complaints, 'complaints'),
    };
  });
}
async function syncBrevo(job: SyncJob, fetchFn: Fetch, now: Date) {
  if (!job.secret) throw new SyncError('The Brevo API key is missing.');
  // Brevo's list statistics are unreliable for campaigns older than about six
  // months, so only recent sent campaigns are synced.
  const start = new Date(now.getTime() - 180 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const end = now.toISOString().slice(0, 10);
  const campaigns: unknown[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const params = new URLSearchParams({
      statistics: 'globalStats',
      status: 'sent',
      limit: '100',
      offset: String(offset),
      sort: 'desc',
      startDate: start,
      endDate: end,
    });
    const body = obj(
      await getJson(
        fetchFn,
        `https://api.brevo.com/v3/emailCampaigns?${params}`,
        { headers: { 'api-key': job.secret, accept: 'application/json' } },
        'Brevo',
      ),
    );
    const page = arr(body.campaigns);
    campaigns.push(...page);
    if (page.length < 100) break;
  }
  return { rows: normalizeBrevo(campaigns) };
}

// --- entry point ----------------------------------------------------------------------

export async function runSync(
  job: SyncJob,
  env: SyncEnv,
  fetchFn: Fetch = fetch,
  now = new Date(),
) {
  switch (job.provider) {
    case 'meta_ads':
      return syncMeta(job, env, fetchFn, now);
    case 'google_ads':
      return syncGoogleAds(job, env, fetchFn, now);
    case 'hubspot':
      return syncHubspot(job, fetchFn);
    case 'brevo':
      return syncBrevo(job, fetchFn, now);
    default:
      throw new SyncError('Unknown provider.');
  }
}

// Only our own messages reach the database and the admin screen.
export function safeMessage(error: unknown): string {
  return error instanceof SyncError
    ? error.message
    : 'The sync failed unexpectedly. Try again later.';
}
