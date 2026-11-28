import assert from 'node:assert/strict';
import test from 'node:test';
import {
  metaLeads,
  normalizeBrevo,
  normalizeGoogle,
  normalizeHubspot,
  hubspotStages,
  runSync,
  safeMessage,
  syncWindow,
  type Fetch,
} from '../supabase/functions/portal-sync/providers.ts';

// Answers requests from a URL-prefix table and records what was sent.
function fakeFetch(routes: [string, unknown, number?][]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn: Fetch = async (url, init) => {
    calls.push({ url, init });
    const route = routes.find(([prefix]) => url.startsWith(prefix));
    if (!route) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(route[1]), { status: route[2] ?? 200 });
  };
  return { fn, calls };
}
const now = new Date('2026-11-29T05:00:00Z');

test('sync window is the last 30 complete UTC days', () => {
  assert.deepEqual(syncWindow(now), { from: '2026-10-30', to: '2026-11-28' });
});

test('Meta lead count prefers on-platform lead form results', () => {
  assert.equal(
    metaLeads([
      { action_type: 'link_click', value: '40' },
      { action_type: 'onsite_conversion.lead_grouped', value: '3' },
      { action_type: 'lead', value: '5' },
    ]),
    5,
  );
  assert.equal(
    metaLeads([
      { action_type: 'offsite_conversion.fb_pixel_lead', value: '2' },
    ]),
    2,
  );
  assert.equal(metaLeads(undefined), 0);
});

test('Meta sync reads currency, follows only Meta paging links and keeps the token out of URLs', async () => {
  const { fn, calls } = fakeFetch([
    [
      'https://graph.facebook.com/v27.0/act_123456?fields=currency',
      { currency: 'npr' },
    ],
    [
      'https://graph.facebook.com/v27.0/act_123456/insights',
      {
        data: [
          {
            date_start: '2026-11-02',
            campaign_id: '11',
            campaign_name: 'Lead form',
            spend: '4000.456',
            impressions: '12000',
            clicks: '180',
            actions: [{ action_type: 'lead', value: '2' }],
          },
        ],
        paging: { next: 'https://evil.example/steal' },
      },
    ],
  ]);
  const result = await runSync(
    {
      provider: 'meta_ads',
      accountRef: 'act_123456',
      settings: {},
      secret: null,
    },
    { metaToken: 'META_SECRET_TOKEN' },
    fn,
    now,
  );
  assert.equal(calls.length, 2, 'does not follow a foreign paging link');
  assert.ok(calls.every((c) => !c.url.includes('META_SECRET_TOKEN')));
  assert.equal(
    (calls[1]!.init!.headers as Record<string, string>).Authorization,
    'Bearer META_SECRET_TOKEN',
  );
  assert.deepEqual(result.rows[0], {
    day: '2026-11-02',
    campaign_id: '11',
    campaign_name: 'Lead form',
    spend: 4000.46,
    impressions: 12000,
    clicks: 180,
    leads: 2,
    currency: 'NPR',
  });
  assert.equal((result as { from: string }).from, '2026-10-30');
});

test('Google Ads converts micros, maps conversions to leads and sends the developer token', async () => {
  const batch = [
    {
      results: [
        {
          segments: { date: '2026-11-03' },
          campaign: { id: '77', name: 'Search ERP' },
          customer: { currencyCode: 'NPR' },
          metrics: {
            costMicros: '3400500000',
            impressions: '1000',
            clicks: '40',
            conversions: 2.6,
          },
        },
      ],
    },
  ];
  assert.equal(normalizeGoogle(batch)[0]!.spend, 3400.5);
  assert.equal(normalizeGoogle(batch)[0]!.leads, 3);
  const { fn, calls } = fakeFetch([
    ['https://oauth2.googleapis.com/token', { access_token: 'ya29.short' }],
    [
      'https://googleads.googleapis.com/v26/customers/1234567890/googleAds:searchStream',
      batch,
    ],
  ]);
  const result = await runSync(
    {
      provider: 'google_ads',
      accountRef: '1234567890',
      settings: {},
      secret: null,
    },
    {
      googleDeveloperToken: 'DEV',
      googleClientId: 'id',
      googleClientSecret: 'cs',
      googleRefreshToken: 'rt',
      googleLoginCustomerId: '111-222-3333',
    },
    fn,
    now,
  );
  const headers = calls[1]!.init!.headers as Record<string, string>;
  assert.equal(headers['developer-token'], 'DEV');
  assert.equal(headers['login-customer-id'], '1112223333');
  assert.match(
    String(calls[1]!.init!.body),
    /BETWEEN '2026-10-30' AND '2026-11-28'/,
  );
  assert.equal(result.rows.length, 1);
});

test('HubSpot maps stages, marks won deals and skips other pipelines', async () => {
  const pipelines = {
    results: [
      {
        id: 'default',
        stages: [
          {
            id: 'appt',
            label: 'Meeting booked',
            displayOrder: 1,
            metadata: { isClosed: 'false', probability: '0.2' },
          },
          {
            id: 'won',
            label: 'Closed won',
            displayOrder: 5,
            metadata: { isClosed: 'true', probability: '1.0' },
          },
          {
            id: 'lost',
            label: 'Closed lost',
            displayOrder: 6,
            metadata: { isClosed: 'true', probability: '0.0' },
          },
        ],
      },
    ],
  };
  const stages = hubspotStages(pipelines, 'default');
  const rows = normalizeHubspot(
    [
      {
        id: '9',
        properties: {
          dealname: 'Example Traders',
          amount: '350000',
          dealstage: 'appt',
          createdate: '2026-11-20T04:00:00Z',
          deal_currency_code: 'npr',
        },
      },
      {
        id: '10',
        properties: {
          dealname: 'Placeholder Labs',
          amount: '300000',
          dealstage: 'won',
          closedate: '2026-11-21T00:00:00Z',
        },
      },
      {
        id: '11',
        properties: { dealname: 'Other pipeline', dealstage: 'unknown' },
      },
    ],
    stages,
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0]!.currency, 'NPR');
  assert.equal(rows[1]!.is_won, true);
  assert.equal(rows[1]!.close_date, '2026-11-21');
  assert.throws(
    () => hubspotStages(pipelines, 'missing'),
    /pipeline was not found/,
  );
  const { fn, calls } = fakeFetch([
    ['https://api.hubapi.com/crm/v3/pipelines/deals', pipelines],
    [
      'https://api.hubapi.com/crm/v3/objects/deals/search',
      {
        results: [
          { id: '9', properties: { dealname: 'A', dealstage: 'appt' } },
        ],
      },
    ],
  ]);
  const result = await runSync(
    {
      provider: 'hubspot',
      accountRef: '123',
      settings: { pipeline_id: 'default' },
      secret: 'pat-xyz',
    },
    {},
    fn,
    now,
  );
  assert.equal(result.rows.length, 1);
  assert.match(String(calls[1]!.init!.body), /"value":"default"/);
});

test('Brevo maps global statistics and asks only for recent sent campaigns', async () => {
  const rows = normalizeBrevo([
    {
      id: 12,
      name: 'Ops sequence',
      sentDate: '2026-11-10T09:00:00.000Z',
      statistics: {
        globalStats: {
          sent: 820,
          delivered: 810,
          uniqueViews: 476,
          uniqueClicks: 98,
          unsubscriptions: 3,
          hardBounces: 4,
          complaints: 0,
        },
      },
    },
  ]);
  assert.deepEqual(rows[0], {
    campaign_id: '12',
    name: 'Ops sequence',
    sent_at: '2026-11-10T09:00:00.000Z',
    sent: 820,
    delivered: 810,
    unique_opens: 476,
    unique_clicks: 98,
    unsubscribes: 3,
    hard_bounces: 4,
    complaints: 0,
  });
  const { fn, calls } = fakeFetch([
    ['https://api.brevo.com/v3/emailCampaigns', { campaigns: [] }],
  ]);
  await runSync(
    {
      provider: 'brevo',
      accountRef: 'Main',
      settings: {},
      secret: 'xkeysib-1',
    },
    {},
    fn,
    now,
  );
  assert.match(calls[0]!.url, /status=sent/);
  assert.match(calls[0]!.url, /startDate=2026-06-02/);
  assert.equal(
    (calls[0]!.init!.headers as Record<string, string>)['api-key'],
    'xkeysib-1',
  );
});

test('bad provider data and refused access fail with safe messages', async () => {
  assert.throws(
    () =>
      normalizeBrevo([
        { id: 1, name: 'x', statistics: { globalStats: { sent: -4 } } },
      ]),
    /Invalid sent/,
  );
  const { fn } = fakeFetch([
    ['https://api.brevo.com/', { message: 'key xkeysib-SECRET invalid' }, 401],
  ]);
  try {
    await runSync(
      {
        provider: 'brevo',
        accountRef: 'Main',
        settings: {},
        secret: 'xkeysib-SECRET',
      },
      {},
      fn,
      now,
    );
    assert.fail('should throw');
  } catch (error) {
    assert.equal(
      safeMessage(error),
      'Brevo refused access. Check the connection permissions.',
    );
    assert.doesNotMatch(safeMessage(error), /SECRET/);
  }
  assert.equal(
    safeMessage(new Error('internal details')),
    'The sync failed unexpectedly. Try again later.',
  );
  await assert.rejects(
    runSync(
      {
        provider: 'meta_ads',
        accountRef: 'act_1234567',
        settings: {},
        secret: null,
      },
      {},
      fn,
      now,
    ),
    /not set up/,
  );
});
