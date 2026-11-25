import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyticsSnapshots,
  dateOffset,
  reportDates,
  searchSnapshots,
} from '../supabase/functions/portal-admin/reporting.ts';
import { parseSnapshot } from '../src/lib/portal/model.ts';

test('Google reporting uses complete matching periods with a processing delay', () => {
  assert.deepEqual(reportDates(new Date('2026-11-15T23:00:00Z')), {
    end: '2026-11-12',
    start: '2026-05-17',
  });
  assert.equal(dateOffset('2024-03-01', -1), '2024-02-29');
});
test('Analytics produces all supported periods, fills absent dates and compares the preceding period', () => {
  const rows = Array.from({ length: 180 }, (_, index) => ({
    dimensionValues: [
      { value: dateOffset('2026-05-17', index).replaceAll('-', '') },
    ],
    metricValues: [{ value: '10' }, { value: '5' }],
  }));
  const sources = Array.from({ length: 10 }, (_, index) => ({
    dimensionValues: [{ value: `Channel ${index}` }],
    metricValues: [{ value: String(index + 1) }],
  }));
  const reports = analyticsSnapshots(
    [{ rows }, ...Array.from({ length: 3 }, () => ({ rows: sources }))],
    '2026-11-12',
    '2026-11-15',
  );
  for (const snapshot of reports) {
    assert.equal(snapshot.daily.length, snapshot.periodDays);
    assert.equal(snapshot.metrics[0]?.value, snapshot.periodDays * 10);
    assert.equal(snapshot.metrics[0]?.previous, snapshot.periodDays * 10);
    assert.equal(snapshot.metrics[1]?.value, 50);
    assert.equal(snapshot.channels.length, 8);
    assert.equal(
      snapshot.channels.reduce((sum, channel) => sum + channel.visits, 0),
      55,
    );
    assert.equal(snapshot.trafficAvailable, true);
  }
  const empty = analyticsSnapshots(
    [{}, {}, {}, {}],
    '2026-11-12',
    '2026-11-15',
  );
  assert.equal(empty[0]?.metrics[0]?.value, 0);
  assert.throws(() =>
    analyticsSnapshots(
      [{ rows: [{ dimensionValues: [{ value: 'invalid' }] }] }, {}, {}, {}],
      '2026-11-12',
      '2026-11-15',
    ),
  );
  assert.throws(() =>
    analyticsSnapshots(
      [{ rowCount: 10001 }, {}, {}, {}],
      '2026-11-12',
      '2026-11-15',
    ),
  );
});
test('Search-only reports preserve unavailable visit data and calculate weighted click-through rates', () => {
  const reports = searchSnapshots(
    [
      { keys: ['2026-11-12'], clicks: 10, impressions: 100, position: 2 },
      { keys: ['2026-11-11'], clicks: 5, impressions: 900, position: 3 },
      { keys: ['2026-11-05'], clicks: 2, impressions: 200, position: 1 },
    ],
    '2026-11-12',
    '2026-11-15',
  );
  assert.equal(reports[0]?.metrics[0]?.value, 15);
  assert.equal(reports[0]?.metrics[0]?.previous, 2);
  assert.equal(reports[0]?.metrics[2]?.value, 1.5);
  const parsed = parseSnapshot({
    ...reports[0],
    daily: [],
    channels: [],
    tasks: [],
    trafficAvailable: false,
  });
  assert.equal(parsed.trafficAvailable, false);
  assert.equal(parsed.daily.length, 0);
  assert.throws(() =>
    parseSnapshot({ ...reports[0], daily: [], channels: [], tasks: [] }),
  );
  assert.throws(() =>
    searchSnapshots(
      [{ keys: ['2026-11-12'], clicks: -1 }],
      '2026-11-12',
      '2026-11-15',
    ),
  );
});
