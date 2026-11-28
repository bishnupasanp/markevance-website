// Turns a Formspree CSV export of the consultation form into rows for the
// portal_import_leads database function. Pure functions, unit-tested.

export interface LeadImportRow {
  external_id: string | null;
  received_on: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  company: string;
  website: string | null;
  sector: string | null;
  budget_band: string | null;
  problem: string | null;
}

// RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines in quotes.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^﻿/, '');
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

const budgetBands: Record<string, string> = {
  'under-50000': 'under_50k',
  '50000-100000': '50k_100k',
  '100000-200000': '100k_200k',
  '200000-plus': '200k_plus',
  unsure: 'not_sure',
};
export function budgetBand(value: string): string | null {
  const key = value.trim().toLowerCase();
  if (budgetBands[key]) return budgetBands[key]!;
  if (/under/.test(key)) return 'under_50k';
  if (/50,?000\s*[–-]\s*100,?000/.test(key)) return '50k_100k';
  if (/100,?000\s*[–-]\s*200,?000/.test(key)) return '100k_200k';
  if (/200,?000\s*\+|200,?000\s*plus/.test(key)) return '200k_plus';
  if (/not sure|unsure/.test(key)) return 'not_sure';
  return null;
}

// Header aliases, checked in order. Formspree uses the form's field names.
const columns: Record<keyof LeadImportRow, RegExp[]> = {
  external_id: [/^(_?id|submission.?id)$/],
  received_on: [/^(_?date|created(_at)?|submitted(_at)?|timestamp)$/],
  name: [/^(full.?)?name$/],
  email: [/^(work.?)?e-?mail$/],
  phone: [/^(phone|whatsapp|mobile)/],
  company: [/^(company|business|organi[sz]ation)/],
  website: [/^(website|url|site)$/],
  sector: [/^(industry|sector)$/],
  budget_band: [/^(monthly.?)?budget$/],
  problem: [/^(challenge|problem|message|objective)$/],
};

function clip(value: string | undefined, max: number) {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed.slice(0, max) : null;
}
function isoDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export interface LeadImportResult {
  rows: LeadImportRow[];
  skipped: number;
  missingColumns: string[];
}

export function leadsFromCsv(text: string): LeadImportResult {
  const [header = [], ...body] = parseCsv(text);
  const names = header.map((cell) => cell.trim().toLowerCase());
  const index = (key: keyof LeadImportRow) =>
    names.findIndex((name) =>
      columns[key].some((pattern) => pattern.test(name)),
    );
  const at = Object.fromEntries(
    (Object.keys(columns) as (keyof LeadImportRow)[]).map((key) => [
      key,
      index(key),
    ]),
  ) as Record<keyof LeadImportRow, number>;
  const missingColumns = (['name', 'company'] as const).filter(
    (key) => at[key] < 0,
  );
  if (missingColumns.length)
    return { rows: [], skipped: body.length, missingColumns };
  const cell = (row: string[], key: keyof LeadImportRow) =>
    at[key] >= 0 ? row[at[key]] : undefined;
  const rows: LeadImportRow[] = [];
  let skipped = 0;
  for (const row of body) {
    const name = clip(cell(row, 'name'), 120);
    const company = clip(cell(row, 'company'), 160);
    if (!name || !company) {
      skipped++;
      continue;
    }
    const email = clip(cell(row, 'email'), 254)?.toLowerCase() ?? null;
    const website = clip(cell(row, 'website'), 250);
    rows.push({
      external_id: clip(cell(row, 'external_id'), 120),
      received_on: isoDate(clip(cell(row, 'received_on'), 40)),
      name,
      email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
      phone: clip(cell(row, 'phone'), 40),
      company,
      website: website && /^https?:\/\/\S{3,}$/.test(website) ? website : null,
      sector: clip(cell(row, 'sector'), 80),
      budget_band: budgetBand(cell(row, 'budget_band') ?? ''),
      problem: clip(cell(row, 'problem'), 4000),
    });
  }
  return { rows, skipped, missingColumns: [] };
}
