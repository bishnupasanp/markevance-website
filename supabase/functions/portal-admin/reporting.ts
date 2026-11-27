import {
  parseSnapshot,
  type PortalSnapshot,
} from '../../../src/lib/portal/model.ts';

export const reportingPeriods = [7, 28, 90] as const;
export function dateOffset(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}
export function reportDates(now = new Date()) {
  // Leave three completed days for Google's processing. Both providers use these dates.
  const end = dateOffset(now.toISOString().slice(0, 10), -3);
  return { end, start: dateOffset(end, -179) };
}
interface GoogleRow {
  dimensionValues?: { value?: string }[];
  metricValues?: { value?: string }[];
}
export interface GoogleReport {
  rows?: GoogleRow[];
  rowCount?: number;
}
function measurement(value: string | undefined): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1e12)
    throw new Error('Invalid reporting measure.');
  return parsed;
}
function dailyValues(report: GoogleReport) {
  if ((report.rowCount ?? 0) > 10000)
    throw new Error('Reporting response is incomplete.');
  return new Map(
    (report.rows ?? []).map((row) => {
      const date = row.dimensionValues?.[0]?.value ?? '';
      if (!/^\d{8}$/.test(date)) throw new Error('Invalid reporting date.');
      return [
        `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`,
        {
          sessions: measurement(row.metricValues?.[0]?.value),
          engaged: measurement(row.metricValues?.[1]?.value),
        },
      ];
    }),
  );
}
export function analyticsSnapshots(
  reports: GoogleReport[],
  end: string,
  updatedAt: string,
): PortalSnapshot[] {
  if (reports.length !== 4) throw new Error('Incomplete Analytics response.');
  const dates = dailyValues(reports[0]!);
  const colors = [
    '#1d63ed',
    '#8aa8ee',
    '#c5a880',
    '#263246',
    '#728f78',
    '#ac7e91',
    '#627f9e',
    '#8a829e',
  ];
  return reportingPeriods.map((periodDays, index) => {
    const periodStart = dateOffset(end, 1 - periodDays);
    const daily = Array.from({ length: periodDays }, (_, day) => {
      const date = dateOffset(periodStart, day);
      return {
        date,
        visits: dates.get(date)?.sessions ?? 0,
        previous: dates.get(dateOffset(date, -periodDays))?.sessions ?? 0,
      };
    });
    const visits = daily.reduce((sum, day) => sum + day.visits, 0);
    const previous = daily.reduce((sum, day) => sum + day.previous, 0);
    const engaged = daily.reduce(
      (sum, day) => sum + (dates.get(day.date)?.engaged ?? 0),
      0,
    );
    const previousEngaged = daily.reduce(
      (sum, day) =>
        sum + (dates.get(dateOffset(day.date, -periodDays))?.engaged ?? 0),
      0,
    );
    const channelReport = reports[index + 1]!;
    if ((channelReport.rowCount ?? 0) > 10000)
      throw new Error('Channel report is incomplete.');
    const sorted = (channelReport.rows ?? [])
      .map((row) => ({
        name: row.dimensionValues?.[0]?.value || 'Unassigned',
        visits: measurement(row.metricValues?.[0]?.value),
      }))
      .sort((a, b) => b.visits - a.visits);
    const channels = sorted.slice(0, 7).map((channel, channelIndex) => ({
      ...channel,
      color: colors[channelIndex]!,
    }));
    if (sorted.length > 7)
      channels.push({
        name: 'Other channels',
        visits: sorted.slice(7).reduce((sum, c) => sum + c.visits, 0),
        color: colors[7]!,
      });
    return parseSnapshot({
      periodDays,
      periodStart,
      periodEnd: end,
      updatedAt,
      trafficAvailable: true,
      daily,
      channels,
      tasks: [],
      metrics: [
        {
          key: 'visits',
          label: 'Website visits',
          value: visits,
          previous,
          unit: 'number',
        },
        {
          key: 'engagement',
          label: 'Engagement rate',
          value: visits ? (engaged / visits) * 100 : 0,
          previous: previous ? (previousEngaged / previous) * 100 : 0,
          unit: 'percent',
        },
      ],
    });
  });
}
export interface SearchRow {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
}
export function searchSnapshots(
  rows: SearchRow[],
  end: string,
  updatedAt: string,
) {
  for (const row of rows) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.keys?.[0] ?? ''))
      throw new Error('Invalid Search Console date.');
    for (const value of [row.clicks, row.impressions, row.position])
      measurement(String(value ?? 0));
  }
  function totals(start: string, finish: string) {
    const selected = rows.filter(
      (row) => row.keys![0]! >= start && row.keys![0]! <= finish,
    );
    const clicks = selected.reduce((sum, r) => sum + (r.clicks ?? 0), 0);
    const impressions = selected.reduce(
      (sum, r) => sum + (r.impressions ?? 0),
      0,
    );
    return {
      clicks,
      impressions,
      ctr: impressions ? (clicks / impressions) * 100 : 0,
    };
  }
  return reportingPeriods.map((periodDays) => {
    const periodStart = dateOffset(end, 1 - periodDays);
    const current = totals(periodStart, end);
    const previous = totals(
      dateOffset(periodStart, -periodDays),
      dateOffset(periodStart, -1),
    );
    return {
      periodDays,
      periodStart,
      periodEnd: end,
      updatedAt,
      metrics: [
        {
          key: 'search',
          label: 'Search clicks',
          value: current.clicks,
          previous: previous.clicks,
          unit: 'number',
        },
        {
          key: 'impressions',
          label: 'Search impressions',
          value: current.impressions,
          previous: previous.impressions,
          unit: 'number',
        },
        {
          key: 'search_ctr',
          label: 'Search click-through rate',
          value: current.ctr,
          previous: previous.ctr,
          unit: 'percent',
        },
      ],
    };
  });
}
