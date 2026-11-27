// @ts-ignore Deno resolves pinned npm imports at deployment.
import { JWT } from 'npm:google-auth-library@11.3.4';
import {
  analyticsSnapshots,
  dateOffset,
  reportDates,
  reportingPeriods,
  searchSnapshots,
  type GoogleReport,
  type SearchRow,
} from './reporting.ts';

export interface GoogleCredentials {
  client_email: string;
  private_key: string;
}
export async function syncGoogle(
  provider: string,
  property: string,
  credentials: GoogleCredentials,
) {
  const client = new JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: [
      provider === 'ga4'
        ? 'https://www.googleapis.com/auth/analytics.readonly'
        : 'https://www.googleapis.com/auth/webmasters.readonly',
    ],
  });
  const { end, start } = reportDates();
  const updatedAt = new Date().toISOString().slice(0, 10);
  if (provider === 'ga4') {
    if (!/^\d{1,20}$/.test(property)) throw new Error('Invalid property ID.');
    const { data } = await client.request({
      url: `https://analyticsdata.googleapis.com/v1beta/properties/${property}:batchRunReports`,
      method: 'POST',
      timeout: 25000,
      retry: false,
      data: {
        requests: [
          {
            dateRanges: [{ startDate: start, endDate: end }],
            dimensions: [{ name: 'date' }],
            metrics: [{ name: 'sessions' }, { name: 'engagedSessions' }],
            limit: 10000,
          },
          ...reportingPeriods.map((days) => ({
            dateRanges: [
              { startDate: dateOffset(end, 1 - days), endDate: end },
            ],
            dimensions: [{ name: 'sessionDefaultChannelGroup' }],
            metrics: [{ name: 'sessions' }],
            limit: 10000,
          })),
        ],
      },
    });
    return analyticsSnapshots(
      (data as { reports: GoogleReport[] }).reports,
      end,
      updatedAt,
    );
  }
  if (provider !== 'search_console')
    throw new Error('Unknown reporting source.');
  const { data } = await client.request({
    url: `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`,
    method: 'POST',
    timeout: 25000,
    retry: false,
    data: {
      startDate: start,
      endDate: end,
      dimensions: ['date'],
      rowLimit: 25000,
      dataState: 'final',
      type: 'web',
    },
  });
  const rows = (data as { rows?: SearchRow[] }).rows ?? [];
  if (rows.length >= 25000) throw new Error('Search report is incomplete.');
  return searchSnapshots(rows, end, updatedAt);
}
