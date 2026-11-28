import { portalClient, readPortalRows } from '../../lib/portal/client.ts';
import {
  leadsFromCsv,
  type LeadImportRow,
} from '../../lib/portal/leads-import.ts';

// Admin screens for portal/phase-1-2.sql. The admin page (admin.ts) owns sign-in,
// the client picker and section switching; it announces each load with a
// `portal-admin:loaded` event and this module renders the delivery sections.
// Row-level security and database functions enforce every permission again.

type Row = Record<string, unknown>;
type Values = {
  text: (name: string) => string | null;
  checked: (name: string) => boolean;
  file: (name: string) => File | null;
};
interface Field {
  name: string;
  label: string;
  type?:
    | 'text'
    | 'email'
    | 'url'
    | 'tel'
    | 'textarea'
    | 'select'
    | 'date'
    | 'datetime-local'
    | 'month'
    | 'number'
    | 'checkbox'
    | 'file';
  required?: boolean;
  max?: number;
  options?: [string, string][];
  wide?: boolean;
  accept?: string;
  hint?: string;
}

const db = portalClient;
let clientId = '';
let available = false;
let busy = false;
let state: Record<string, Row[]> = {};

// --- small DOM helpers ------------------------------------------------------

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  className = '',
) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function panel(name: string) {
  return document.querySelector<HTMLElement>(`[data-delivery-admin="${name}"]`);
}
function put(name: string, ...nodes: Node[]) {
  panel(name)?.replaceChildren(...nodes);
}
function notify(message: string, error = false) {
  const status = document.querySelector<HTMLElement>('[data-admin-status]');
  if (!status) return;
  status.textContent = message;
  status.toggleAttribute('data-error', error);
  if (error) {
    status.tabIndex = -1;
    status.focus();
  }
}
function button(text: string, onClick: () => void, primary = false) {
  const node = el(
    'button',
    text,
    primary ? 'portal-small-button admin-primary' : 'portal-small-button',
  );
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
function card(title: string, ...children: Node[]) {
  const section = el('section', '', 'portal-card');
  const heading = el('div', '', 'portal-card-heading');
  heading.append(el('h2', title));
  section.append(heading, ...children);
  return section;
}
function emptyNote(text: string) {
  return el('p', text, 'portal-muted');
}
const day = (value: unknown) =>
  typeof value === 'string'
    ? new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeZone: 'Asia/Kathmandu',
      }).format(new Date(value.length === 10 ? `${value}T00:00:00Z` : value))
    : '—';
const when = (value: unknown) =>
  typeof value === 'string'
    ? new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kathmandu',
      }).format(new Date(value))
    : '—';
const s = (value: unknown) => (typeof value === 'string' ? value : '');
const pretty = (value: unknown) => s(value).replaceAll('_', ' ');

// Values that may be shown back to an admin are already validated by the
// database; error messages are reduced to plain guidance.
function friendly(error: unknown): string {
  const e = error as { code?: string; message?: string } | null;
  if (e?.code === 'P0001' && e.message && e.message.length < 200)
    return e.message;
  if (e?.code === '23505') return 'That already exists.';
  if (e?.code === '23514' || e?.code === '22P02' || e?.code === '22007')
    return 'Some values are not allowed. Check dates, numbers, links (https) and required reasons.';
  if (e?.code === '42501') return 'Your account cannot make that change.';
  if (error instanceof Error && error.message.length < 200 && !e?.code)
    return error.message;
  return 'The change could not be saved. Refresh and try again.';
}
async function check<T extends { error: unknown }>(
  result: PromiseLike<T> | T,
): Promise<T> {
  const value = await result;
  if (value.error) throw value.error;
  return value;
}

// Runs one change, then reloads this module's data.
async function run(
  trigger: HTMLButtonElement | null,
  working: string,
  operation: () => Promise<string>,
) {
  if (busy || !db) return;
  busy = true;
  if (trigger) trigger.disabled = true;
  notify(working);
  try {
    const message = await operation();
    await load();
    notify(message);
  } catch (error) {
    notify(friendly(error), true);
  } finally {
    busy = false;
    if (trigger?.isConnected) trigger.disabled = false;
  }
}

function form(
  fields: Field[],
  submitLabel: string,
  onSubmit: (values: Values, form: HTMLFormElement) => Promise<string>,
) {
  const node = el('form', '', 'admin-form admin-grid-form');
  node.noValidate = false;
  for (const field of fields) {
    const id = `dl-${Math.random().toString(36).slice(2, 9)}`;
    const wrap = el(
      'div',
      '',
      field.type === 'checkbox'
        ? 'admin-check'
        : field.wide || field.type === 'textarea'
          ? 'admin-wide'
          : '',
    );
    const label = el('label', field.label);
    label.htmlFor = id;
    let input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
    if (field.type === 'textarea') {
      input = el('textarea');
      input.rows = 3;
    } else if (field.type === 'select') {
      input = el('select');
      for (const [value, text] of field.options ?? [])
        input.append(Object.assign(el('option', text), { value }));
    } else {
      input = el('input');
      input.type = field.type ?? 'text';
      if (field.accept) input.accept = field.accept;
      if (field.type === 'number') {
        input.min = '0';
        input.step = 'any';
        input.inputMode = 'decimal';
      }
    }
    input.id = id;
    input.name = field.name;
    if (field.required) input.required = true;
    if (field.max && 'maxLength' in input) input.maxLength = field.max;
    if (field.type === 'checkbox') wrap.append(input, label);
    else wrap.append(label, input);
    if (field.hint) wrap.append(el('small', field.hint, 'portal-muted'));
    node.append(wrap);
  }
  const actions = el('div', '', 'admin-actions');
  const submit = el('button', submitLabel, 'portal-small-button admin-primary');
  submit.type = 'submit';
  actions.append(submit);
  node.append(actions);
  const values: Values = {
    text: (name) => {
      const input = node.elements.namedItem(name) as HTMLInputElement | null;
      const value = input?.value.trim() ?? '';
      return value ? value : null;
    },
    checked: (name) =>
      (node.elements.namedItem(name) as HTMLInputElement | null)?.checked ??
      false,
    file: (name) =>
      (node.elements.namedItem(name) as HTMLInputElement | null)?.files?.[0] ??
      null,
  };
  node.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!node.reportValidity()) return;
    void run(submit, 'Saving…', async () => {
      const message = await onSubmit(values, node);
      node.reset();
      delete node.dataset.editing;
      return message;
    });
  });
  return node;
}
function fillForm(
  node: HTMLFormElement,
  row: Row,
  map: Record<string, (row: Row) => string | boolean>,
  jump = true,
) {
  for (const [name, read] of Object.entries(map)) {
    const input = node.elements.namedItem(name) as HTMLInputElement | null;
    if (!input) continue;
    const value = read(row);
    if (typeof value === 'boolean') input.checked = value;
    else input.value = value;
  }
  if (!jump) return;
  node.scrollIntoView({ block: 'start' });
  (node.elements[0] as HTMLElement | undefined)?.focus();
}
const toLocalInput = (iso: string) => {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
const int = (value: string | null) =>
  value ? Math.max(0, Math.round(Number(value))) : 0;

// Files go to <client>/<timestamp>-<safe name>; storage policies check the folder.
async function upload(file: File): Promise<string> {
  if (file.size > 25 * 1024 * 1024)
    throw new Error('Files must be 25 MB or smaller.');
  const safe =
    file.name
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[^a-z0-9]+/, '')
      .slice(-120) || 'file';
  const path = `${clientId}/${Date.now()}-${safe}`;
  await check(
    db!.storage.from('portal-files').upload(path, file, {
      contentType: file.type || undefined,
      upsert: false,
    }),
  );
  return path;
}
async function removeFile(path: unknown) {
  if (typeof path === 'string' && path)
    await db!.storage.from('portal-files').remove([path]);
}

// Comment thread shared by approvals and requests.
function thread(type: 'approval' | 'request', id: string) {
  const wrap = el('div', '', 'admin-thread');
  for (const note of (state.comments ?? []).filter(
    (c) => c.subject_type === type && c.subject_id === id,
  ))
    wrap.append(
      el('p', `${when(note.created_at)} — ${s(note.body)}`, 'portal-muted'),
    );
  wrap.append(
    form(
      [
        {
          name: 'body',
          label: 'Reply',
          type: 'textarea',
          required: true,
          max: 4000,
        },
      ],
      'Post reply',
      async (v) => {
        await check(
          db!.rpc('portal_add_comment', {
            p_subject_type: type,
            p_subject_id: id,
            p_body: v.text('body'),
          }),
        );
        return 'Reply posted.';
      },
    ),
  );
  return wrap;
}
function details(
  title: string,
  meta: string,
  open = false,
  ...children: Node[]
) {
  const node = el('details', '', 'admin-detail');
  node.open = open;
  const summary = el('summary');
  summary.append(el('strong', title), el('small', meta));
  node.append(summary, ...children);
  return node;
}

// --- Leads (all clients) -------------------------------------------------------

const triageOptions: [string, string][] = [
  ['new', 'New'],
  ['go', 'GO'],
  ['investigate', 'INVESTIGATE'],
  ['nurture', 'NURTURE'],
  ['disqualify', 'DISQUALIFY'],
];
const budgetOptions: [string, string][] = [
  ['', 'Not given'],
  ['under_50k', 'Under NPR 50,000'],
  ['50k_100k', 'NPR 50,000 – 100,000'],
  ['100k_200k', 'NPR 100,000 – 200,000'],
  ['200k_plus', 'NPR 200,000+'],
  ['not_sure', 'Not sure'],
];
let leadFilter = 'open';

function renderLeads() {
  const leads = (state.leads ?? []).filter((lead) =>
    leadFilter === 'all'
      ? true
      : leadFilter === 'open'
        ? ['new', 'go', 'investigate'].includes(s(lead.triage))
        : lead.triage === leadFilter,
  );
  const filter = el('select');
  filter.setAttribute('aria-label', 'Show leads');
  for (const [value, text] of [
    ['open', 'Open (new, GO, investigate)'],
    ['all', 'All leads'],
    ...triageOptions,
  ] as [string, string][])
    filter.append(
      Object.assign(el('option', text), {
        value,
        selected: value === leadFilter,
      }),
    );
  filter.addEventListener('change', () => {
    leadFilter = filter.value;
    renderLeads();
  });

  const list = el('div', '', 'admin-stack');
  if (!leads.length) list.append(emptyNote('No leads in this view.'));
  for (const lead of leads) {
    const triage = form(
      [
        {
          name: 'triage',
          label: 'Triage',
          type: 'select',
          options: triageOptions,
        },
        {
          name: 'triage_reason',
          label: 'Reason (required unless new)',
          type: 'textarea',
          max: 1000,
        },
        {
          name: 'missing_evidence',
          label: 'Missing evidence',
          type: 'textarea',
          max: 1000,
        },
        { name: 'next_step', label: 'Next step', max: 500 },
        { name: 'next_step_on', label: 'Next step date', type: 'date' },
      ],
      'Save triage',
      async (v) => {
        await check(
          db!
            .from('portal_leads')
            .update({
              triage: v.text('triage'),
              triage_reason: v.text('triage_reason'),
              missing_evidence: v.text('missing_evidence'),
              next_step: v.text('next_step'),
              next_step_on: v.text('next_step_on'),
            })
            .eq('id', s(lead.id)),
        );
        return 'Lead triage saved.';
      },
    );
    queueMicrotask(() =>
      fillForm(
        triage,
        lead,
        {
          triage: (r) => s(r.triage),
          triage_reason: (r) => s(r.triage_reason),
          missing_evidence: (r) => s(r.missing_evidence),
          next_step: (r) => s(r.next_step),
          next_step_on: (r) => s(r.next_step_on),
        },
        false,
      ),
    );
    const info = el('dl', '', 'admin-facts');
    for (const [term, value] of [
      ['Email', s(lead.email)],
      ['Phone', s(lead.phone)],
      ['Website', s(lead.website)],
      ['Sector', s(lead.sector)],
      [
        'Budget',
        budgetOptions.find(([v]) => v === lead.budget_band)?.[1] ?? '',
      ],
      ['Source', pretty(lead.source)],
      ['Where it breaks', s(lead.problem)],
    ]) {
      if (!value) continue;
      const row = el('div');
      row.append(el('dt', term), el('dd', value));
      info.append(row);
    }
    const remove = button('Delete lead', () => {
      if (
        !confirm(
          `Delete the lead from ${s(lead.company)}? This cannot be undone.`,
        )
      )
        return;
      void run(remove, 'Deleting…', async () => {
        await check(db!.from('portal_leads').delete().eq('id', s(lead.id)));
        return 'Lead deleted.';
      });
    });
    list.append(
      details(
        `${s(lead.company)} · ${s(lead.name)}`,
        `${pretty(lead.triage).toUpperCase()} · received ${day(lead.received_on)}`,
        lead.triage === 'new',
        info,
        triage,
        remove,
      ),
    );
  }

  const add = form(
    [
      { name: 'name', label: 'Name', required: true, max: 120 },
      { name: 'company', label: 'Company', required: true, max: 160 },
      { name: 'email', label: 'Email', type: 'email', max: 254 },
      { name: 'phone', label: 'Phone / WhatsApp', type: 'tel', max: 40 },
      { name: 'website', label: 'Website', type: 'url', max: 250 },
      { name: 'sector', label: 'Sector', max: 80 },
      {
        name: 'budget_band',
        label: 'Monthly budget',
        type: 'select',
        options: budgetOptions,
      },
      {
        name: 'source',
        label: 'Source',
        type: 'select',
        options: [
          ['formspree', 'Website form'],
          ['whatsapp', 'WhatsApp'],
          ['email', 'Email'],
          ['referral', 'Referral'],
          ['outbound', 'Outbound'],
          ['event', 'Event'],
          ['other', 'Other'],
        ],
      },
      { name: 'received_on', label: 'Received on', type: 'date' },
      {
        name: 'problem',
        label: 'Where does pipeline break?',
        type: 'textarea',
        max: 4000,
      },
    ],
    'Add lead',
    async (v) => {
      await check(
        db!.from('portal_leads').insert({
          name: v.text('name'),
          company: v.text('company'),
          email: v.text('email')?.toLowerCase() ?? null,
          phone: v.text('phone'),
          website: v.text('website'),
          sector: v.text('sector'),
          budget_band: v.text('budget_band'),
          source: v.text('source') ?? 'formspree',
          received_on: v.text('received_on') ?? undefined,
          problem: v.text('problem'),
        }),
      );
      return 'Lead added.';
    },
  );

  // Formspree CSV import with a preview before anything is written.
  const importBox = el('div', '', 'admin-stack');
  const fileInput = el('input');
  fileInput.type = 'file';
  fileInput.accept = '.csv,text/csv';
  fileInput.id = 'lead-import-file';
  const fileLabel = el('label', 'Formspree CSV export');
  fileLabel.htmlFor = fileInput.id;
  const preview = el('p', '', 'portal-muted');
  let pending: LeadImportRow[] = [];
  const importButton = button(
    'Import leads',
    () => {
      if (!pending.length) return;
      void run(importButton, 'Importing…', async () => {
        let added = 0;
        for (let i = 0; i < pending.length; i += 500) {
          const { data } = await check(
            db!.rpc('portal_import_leads', {
              p_rows: pending.slice(i, i + 500),
            }),
          );
          added += Number(data ?? 0);
        }
        const total = pending.length;
        pending = [];
        fileInput.value = '';
        return `${added} new lead${added === 1 ? '' : 's'} imported; ${total - added} already in the list.`;
      });
    },
    true,
  );
  importButton.disabled = true;
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    pending = [];
    importButton.disabled = true;
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      preview.textContent = 'Choose a CSV under 2 MB.';
      return;
    }
    const result = leadsFromCsv(await file.text());
    if (result.missingColumns.length) {
      preview.textContent = `This file has no ${result.missingColumns.join(' or ')} column. Export the consultation form submissions from Formspree as CSV.`;
      return;
    }
    pending = result.rows;
    importButton.disabled = !pending.length;
    preview.textContent = `${pending.length} lead${pending.length === 1 ? '' : 's'} ready to import${result.skipped ? `; ${result.skipped} row${result.skipped === 1 ? '' : 's'} skipped (no name or company)` : ''}. Rows already imported are skipped automatically.`;
  });
  importBox.append(fileLabel, fileInput, preview, importButton);

  const toolbar = el('div', '', 'admin-actions');
  toolbar.append(filter);
  put(
    'leads',
    card('Leads', toolbar, list),
    card('Add a lead', add),
    card('Import from Formspree', importBox),
  );
}

// --- Meetings and briefs -----------------------------------------------------

function renderMeetings() {
  const fields: Field[] = [
    { name: 'account_name', label: 'Account', required: true, max: 160 },
    {
      name: 'account_details',
      label: 'Account details',
      max: 500,
      hint: 'Sector · size · city',
    },
    { name: 'contact_name', label: 'Contact name', required: true, max: 120 },
    { name: 'contact_role', label: 'Contact role', max: 120 },
    { name: 'contact_email', label: 'Contact email', type: 'email', max: 254 },
    { name: 'contact_phone', label: 'Contact phone', type: 'tel', max: 40 },
    {
      name: 'scheduled_at',
      label: 'Meeting time (your local time)',
      type: 'datetime-local',
      required: true,
    },
    {
      name: 'meeting_link',
      label: 'Meeting link (https)',
      type: 'url',
      max: 500,
    },
    {
      name: 'client_owner',
      label: 'Client’s owner for this meeting',
      max: 120,
    },
    { name: 'source', label: 'Source', max: 160 },
    { name: 'why_now', label: 'Why now', type: 'textarea', max: 2000 },
    { name: 'need', label: 'Need', max: 500 },
    { name: 'budget', label: 'Budget', max: 500 },
    { name: 'authority', label: 'Authority', max: 500 },
    { name: 'timeline', label: 'Timeline', max: 500 },
    {
      name: 'context',
      label: 'Context for the client’s team',
      type: 'textarea',
      max: 4000,
    },
    { name: 'published', label: 'Publish to the client now', type: 'checkbox' },
  ];
  const brief = form(fields, 'Save meeting brief', async (v, node) => {
    const row = {
      account_name: v.text('account_name'),
      account_details: v.text('account_details'),
      contact_name: v.text('contact_name'),
      contact_role: v.text('contact_role'),
      contact_email: v.text('contact_email'),
      contact_phone: v.text('contact_phone'),
      scheduled_at: new Date(v.text('scheduled_at')!).toISOString(),
      meeting_link: v.text('meeting_link'),
      client_owner: v.text('client_owner'),
      source: v.text('source'),
      why_now: v.text('why_now'),
      need: v.text('need'),
      budget: v.text('budget'),
      authority: v.text('authority'),
      timeline: v.text('timeline'),
      context: v.text('context'),
      published: v.checked('published'),
    };
    const editing = node.dataset.editing;
    if (editing)
      await check(db!.from('portal_meetings').update(row).eq('id', editing));
    else
      await check(
        db!.from('portal_meetings').insert({ ...row, client_id: clientId }),
      );
    return editing ? 'Meeting brief updated.' : 'Meeting brief saved.';
  });
  const list = el('div', '', 'admin-stack');
  const meetings = state.meetings ?? [];
  if (!meetings.length)
    list.append(emptyNote('No meetings logged for this client yet.'));
  for (const meeting of meetings) {
    const statusSelect = el('select');
    statusSelect.setAttribute('aria-label', 'Meeting status');
    for (const value of [
      'booked',
      'rescheduled',
      'cancelled',
      'attended',
      'no_show',
      'opportunity',
      'not_fit',
    ])
      statusSelect.append(
        Object.assign(el('option', pretty(value)), {
          value,
          selected: value === meeting.status,
        }),
      );
    const save = button(
      'Save status',
      () =>
        void run(save, 'Saving…', async () => {
          await check(
            db!
              .from('portal_meetings')
              .update({ status: statusSelect.value })
              .eq('id', s(meeting.id)),
          );
          return 'Meeting status saved.';
        }),
    );
    const toggle = button(
      meeting.published ? 'Unpublish' : 'Publish to client',
      () =>
        void run(toggle, 'Saving…', async () => {
          await check(
            db!
              .from('portal_meetings')
              .update({ published: !meeting.published })
              .eq('id', s(meeting.id)),
          );
          return meeting.published
            ? 'Hidden from the client.'
            : 'Published to the client.';
        }),
    );
    const edit = button('Edit brief', () => {
      brief.dataset.editing = s(meeting.id);
      fillForm(brief, meeting, {
        ...Object.fromEntries(
          fields
            .filter((f) => f.type !== 'checkbox' && f.name !== 'scheduled_at')
            .map((f) => [f.name, (r: Row) => s(r[f.name])]),
        ),
        scheduled_at: (r) => toLocalInput(s(r.scheduled_at)),
        published: (r) => r.published === true,
      });
    });
    const row = el('div', '', 'admin-actions');
    row.append(statusSelect, save, toggle, edit);
    list.append(
      details(
        `${s(meeting.account_name)} · ${s(meeting.contact_name)}`,
        `${when(meeting.scheduled_at)} · ${pretty(meeting.status)} · ${meeting.published ? 'published' : 'draft'}${meeting.outcome_note ? ` · note: ${s(meeting.outcome_note)}` : ''}`,
        false,
        row,
      ),
    );
  }
  put(
    'meetings',
    card('Meetings for this client', list),
    card('Log a meeting brief', brief),
  );
}

// --- Monthly numbers ----------------------------------------------------------

function renderNumbers() {
  const entry = form(
    [
      { name: 'month', label: 'Month', type: 'month', required: true },
      { name: 'leads', label: 'Leads', type: 'number' },
      { name: 'qualified', label: 'Qualified', type: 'number' },
      { name: 'booked', label: 'Meetings booked', type: 'number' },
      { name: 'attended', label: 'Meetings attended', type: 'number' },
      { name: 'opportunities', label: 'Opportunities', type: 'number' },
      {
        name: 'ad_spend',
        label: 'Ad spend',
        type: 'number',
        hint: 'Paid to ad platforms; separate from fees.',
      },
      {
        name: 'currency',
        label: 'Currency',
        type: 'select',
        options: [
          ['NPR', 'NPR'],
          ['USD', 'USD'],
          ['INR', 'INR'],
        ],
      },
      { name: 'notes', label: 'Notes', type: 'textarea', max: 2000 },
      {
        name: 'published',
        label: 'Show this month to the client',
        type: 'checkbox',
      },
    ],
    'Save month',
    async (v) => {
      const spend = v.text('ad_spend');
      await check(
        db!.from('portal_monthly_metrics').upsert(
          {
            client_id: clientId,
            month: `${v.text('month')}-01`,
            leads: int(v.text('leads')),
            qualified: int(v.text('qualified')),
            booked: int(v.text('booked')),
            attended: int(v.text('attended')),
            opportunities: int(v.text('opportunities')),
            ad_spend: spend ? Number(spend) : null,
            currency: v.text('currency') ?? 'NPR',
            notes: v.text('notes'),
            published: v.checked('published'),
            source: 'manual',
          },
          { onConflict: 'client_id,month' },
        ),
      );
      return 'Month saved. Qualified cannot exceed leads, and attended cannot exceed booked.';
    },
  );
  const table = el('table', '', 'portal-table');
  const head = el('tr');
  for (const name of [
    'Month',
    'Leads',
    'Qualified',
    'Booked',
    'Attended',
    'Opps',
    'Ad spend',
    'Client sees',
    '',
  ])
    head.append(Object.assign(el('th', name), { scope: 'col' }));
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  for (const m of state.metrics ?? []) {
    const tr = el('tr');
    for (const cell of [
      s(m.month).slice(0, 7),
      String(m.leads),
      String(m.qualified),
      String(m.booked),
      String(m.attended),
      String(m.opportunities),
      m.ad_spend == null ? '—' : `${s(m.currency)} ${m.ad_spend}`,
      m.published ? 'Yes' : 'No',
    ])
      tr.append(el('td', cell));
    const td = el('td');
    td.append(
      button('Edit', () =>
        fillForm(entry, m, {
          month: (r) => s(r.month).slice(0, 7),
          leads: (r) => String(r.leads),
          qualified: (r) => String(r.qualified),
          booked: (r) => String(r.booked),
          attended: (r) => String(r.attended),
          opportunities: (r) => String(r.opportunities),
          ad_spend: (r) => (r.ad_spend == null ? '' : String(r.ad_spend)),
          currency: (r) => s(r.currency),
          notes: (r) => s(r.notes),
          published: (r) => r.published === true,
        }),
      ),
    );
    tr.append(td);
    body.append(tr);
  }
  table.append(thead, body);
  const wrap = el('div', '', 'portal-table-wrap');
  wrap.append(table);
  put(
    'numbers',
    card(
      'Monthly pipeline numbers',
      (state.metrics ?? []).length ? wrap : emptyNote('No months entered yet.'),
    ),
    card('Enter or update a month', entry),
  );
}

// --- Reports and files -------------------------------------------------------------

function renderMonthly() {
  const report = form(
    [
      { name: 'title', label: 'Title', required: true, max: 160 },
      {
        name: 'period_start',
        label: 'Period start',
        type: 'date',
        required: true,
      },
      { name: 'period_end', label: 'Period end', type: 'date', required: true },
      {
        name: 'what_happened',
        label: 'What happened',
        type: 'textarea',
        max: 2000,
      },
      { name: 'why_it_happened', label: 'Why', type: 'textarea', max: 2000 },
      {
        name: 'what_we_learned',
        label: 'What we learned',
        type: 'textarea',
        max: 2000,
      },
      {
        name: 'what_changes',
        label: 'What changes next',
        type: 'textarea',
        max: 2000,
      },
      {
        name: 'needs_from_client',
        label: 'What we need from the client',
        type: 'textarea',
        max: 2000,
      },
      {
        name: 'file',
        label: 'Full report (PDF, optional)',
        type: 'file',
        accept: 'application/pdf',
      },
      {
        name: 'published',
        label: 'Publish to the client now',
        type: 'checkbox',
      },
    ],
    'Save report',
    async (v) => {
      const file = v.file('file');
      const path = file ? await upload(file) : null;
      const result = await db!.from('portal_reports').insert({
        client_id: clientId,
        title: v.text('title'),
        period_start: v.text('period_start'),
        period_end: v.text('period_end'),
        what_happened: v.text('what_happened'),
        why_it_happened: v.text('why_it_happened'),
        what_we_learned: v.text('what_we_learned'),
        what_changes: v.text('what_changes'),
        needs_from_client: v.text('needs_from_client'),
        file_path: path,
        published: v.checked('published'),
      });
      if (result.error) {
        await removeFile(path);
        throw result.error;
      }
      return 'Report saved.';
    },
  );
  const reports = el('div', '', 'admin-stack');
  if (!(state.reports ?? []).length)
    reports.append(emptyNote('No monthly reports yet.'));
  for (const r of state.reports ?? []) {
    const row = el('div', '', 'admin-actions');
    const toggle = button(
      r.published ? 'Unpublish' : 'Publish',
      () =>
        void run(toggle, 'Saving…', async () => {
          await check(
            db!
              .from('portal_reports')
              .update({ published: !r.published })
              .eq('id', s(r.id)),
          );
          return r.published
            ? 'Report hidden from the client.'
            : 'Report published.';
        }),
    );
    const remove = button('Delete', () => {
      if (!confirm(`Delete “${s(r.title)}”? This cannot be undone.`)) return;
      void run(remove, 'Deleting…', async () => {
        await check(db!.from('portal_reports').delete().eq('id', s(r.id)));
        await removeFile(r.file_path);
        return 'Report deleted.';
      });
    });
    row.append(toggle, remove);
    reports.append(
      details(
        s(r.title),
        `${day(r.period_start)} – ${day(r.period_end)} · ${r.published ? 'published' : 'draft'}${r.file_path ? ' · PDF attached' : ''}`,
        false,
        row,
      ),
    );
  }
  const doc = form(
    [
      {
        name: 'kind',
        label: 'Type',
        type: 'select',
        options: [
          ['proposal', 'Proposal'],
          ['scope', 'Scope'],
          ['contract', 'Contract'],
          ['invoice', 'Invoice'],
          ['brand_asset', 'Brand asset'],
          ['other', 'Other'],
        ],
      },
      { name: 'title', label: 'Title', required: true, max: 160 },
      {
        name: 'file',
        label: 'File (PDF, image, Office or CSV; up to 25 MB)',
        type: 'file',
        required: true,
        wide: true,
      },
      {
        name: 'visible_to_client',
        label: 'Client can see and download it',
        type: 'checkbox',
      },
    ],
    'Upload document',
    async (v) => {
      const path = await upload(v.file('file')!);
      const result = await db!.from('portal_documents').insert({
        client_id: clientId,
        kind: v.text('kind'),
        title: v.text('title'),
        file_path: path,
        visible_to_client: v.checked('visible_to_client'),
      });
      if (result.error) {
        await removeFile(path);
        throw result.error;
      }
      return 'Document uploaded.';
    },
  );
  const docs = el('div', '', 'admin-stack');
  if (!(state.documents ?? []).length)
    docs.append(emptyNote('No documents uploaded yet.'));
  for (const d of state.documents ?? []) {
    const row = el('div', '', 'admin-actions');
    const toggle = button(
      d.visible_to_client ? 'Hide from client' : 'Show to client',
      () =>
        void run(toggle, 'Saving…', async () => {
          await check(
            db!
              .from('portal_documents')
              .update({ visible_to_client: !d.visible_to_client })
              .eq('id', s(d.id)),
          );
          return 'Document visibility saved.';
        }),
    );
    const remove = button('Delete', () => {
      if (
        !confirm(`Delete “${s(d.title)}” and its file? This cannot be undone.`)
      )
        return;
      void run(remove, 'Deleting…', async () => {
        await check(db!.from('portal_documents').delete().eq('id', s(d.id)));
        await removeFile(d.file_path);
        return 'Document deleted.';
      });
    });
    row.append(toggle, remove);
    docs.append(
      details(
        s(d.title),
        `${pretty(d.kind)} · ${day(d.created_at)} · ${d.visible_to_client ? 'visible' : 'hidden'}`,
        false,
        row,
      ),
    );
  }
  put(
    'monthly',
    card('Monthly reports', reports),
    card('Write a monthly report', report),
    card('Documents', docs),
    card('Upload a document', doc),
  );
}

// --- Approvals ---------------------------------------------------------------

function renderApprovals() {
  const send = form(
    [
      {
        name: 'kind',
        label: 'Type',
        type: 'select',
        options: [
          ['ad_creative', 'Ad creative'],
          ['landing_page', 'Landing page'],
          ['email_sequence', 'Email sequence'],
          ['linkedin_sequence', 'LinkedIn sequence'],
          ['content', 'Content'],
          ['other', 'Other'],
        ],
      },
      { name: 'title', label: 'Title', required: true, max: 160 },
      {
        name: 'description',
        label: 'What should they check?',
        type: 'textarea',
        max: 4000,
      },
      {
        name: 'preview_url',
        label: 'Preview link (https)',
        type: 'url',
        max: 500,
      },
      { name: 'due_on', label: 'Decision needed by', type: 'date' },
      { name: 'file', label: 'Attachment (optional)', type: 'file' },
    ],
    'Send for approval',
    async (v) => {
      const file = v.file('file');
      const path = file ? await upload(file) : null;
      const result = await db!.from('portal_approvals').insert({
        client_id: clientId,
        kind: v.text('kind'),
        title: v.text('title'),
        description: v.text('description'),
        preview_url: v.text('preview_url'),
        due_on: v.text('due_on'),
        file_path: path,
      });
      if (result.error) {
        await removeFile(path);
        throw result.error;
      }
      return 'Sent to the client for approval.';
    },
  );
  const list = el('div', '', 'admin-stack');
  if (!(state.approvals ?? []).length)
    list.append(emptyNote('Nothing sent for approval yet.'));
  for (const a of state.approvals ?? []) {
    const row = el('div', '', 'admin-actions');
    if (a.status === 'changes_requested')
      row.append(
        button(
          'Mark revised and re-send',
          () =>
            void run(null, 'Saving…', async () => {
              await check(
                db!
                  .from('portal_approvals')
                  .update({ status: 'pending' })
                  .eq('id', s(a.id)),
              );
              return 'Re-sent for approval.';
            }),
        ),
      );
    if (a.status === 'pending')
      row.append(
        button(
          'Withdraw',
          () =>
            void run(null, 'Saving…', async () => {
              await check(
                db!
                  .from('portal_approvals')
                  .update({ status: 'withdrawn' })
                  .eq('id', s(a.id)),
              );
              return 'Withdrawn.';
            }),
        ),
      );
    const meta = `${pretty(a.kind)} · ${pretty(a.status)}${a.decision_note ? ` · client note: ${s(a.decision_note)}` : ''}`;
    list.append(
      details(
        s(a.title),
        meta,
        a.status === 'changes_requested',
        row,
        thread('approval', s(a.id)),
      ),
    );
  }
  put(
    'approvals',
    card('Approvals', list),
    card('Send something for approval', send),
  );
}

// --- Requests ---------------------------------------------------------------

function renderRequests() {
  const list = el('div', '', 'admin-stack');
  if (!(state.requests ?? []).length)
    list.append(emptyNote('No requests from this client.'));
  for (const r of state.requests ?? []) {
    const select = el('select');
    select.setAttribute('aria-label', 'Request status');
    for (const value of [
      'open',
      'in_progress',
      'waiting_on_client',
      'done',
      'closed',
    ])
      select.append(
        Object.assign(el('option', pretty(value)), {
          value,
          selected: value === r.status,
        }),
      );
    const save = button(
      'Save status',
      () =>
        void run(save, 'Saving…', async () => {
          await check(
            db!
              .from('portal_requests')
              .update({ status: select.value })
              .eq('id', s(r.id)),
          );
          return 'Request updated.';
        }),
    );
    const row = el('div', '', 'admin-actions');
    row.append(select, save);
    const body = r.body ? el('p', s(r.body)) : el('span');
    list.append(
      details(
        s(r.title),
        `${pretty(r.priority)} · ${pretty(r.status)} · ${day(r.created_at)}`,
        ['open', 'in_progress'].includes(s(r.status)),
        body,
        row,
        thread('request', s(r.id)),
      ),
    );
  }
  put('requests', card('Client requests', list));
}

// --- Onboarding and definitions ------------------------------------------------

function renderOnboarding() {
  const items = state.onboarding ?? [];
  const list = el('div', '', 'admin-stack');
  if (!items.length)
    list.append(
      emptyNote('No checklist yet.'),
      button(
        'Add the standard 7-step checklist',
        () =>
          void run(null, 'Adding…', async () => {
            await check(
              db!.rpc('portal_seed_onboarding', { p_client_id: clientId }),
            );
            return 'Standard checklist added.';
          }),
        true,
      ),
    );
  for (const item of items) {
    const row = el('div', '', 'admin-item');
    const copy = el('div', '', 'admin-item-copy');
    copy.append(
      el('strong', `${item.done ? '✓ ' : ''}${s(item.label)}`),
      el('small', item.owner === 'client' ? 'Client step' : 'Markevance step'),
    );
    row.append(
      copy,
      button(
        item.done ? 'Reopen' : 'Mark done',
        () =>
          void run(null, 'Saving…', async () => {
            await check(
              db!.rpc('portal_set_onboarding_done', {
                p_item_id: s(item.id),
                p_done: !item.done,
              }),
            );
            return 'Checklist updated.';
          }),
      ),
    );
    list.append(row);
  }
  const add = form(
    [
      { name: 'label', label: 'Step', required: true, max: 200 },
      {
        name: 'owner',
        label: 'Who does it',
        type: 'select',
        options: [
          ['client', 'Client'],
          ['markevance', 'Markevance'],
        ],
      },
      {
        name: 'category',
        label: 'Category',
        type: 'select',
        options: [
          ['access', 'Access'],
          ['people', 'People'],
          ['definitions', 'Definitions'],
          ['contract', 'Contract'],
          ['kickoff', 'Kickoff'],
          ['other', 'Other'],
        ],
      },
      { name: 'help_url', label: 'Help link (https)', type: 'url', max: 500 },
      { name: 'detail', label: 'Instructions', type: 'textarea', max: 1000 },
    ],
    'Add step',
    async (v) => {
      const position =
        Math.max(0, ...items.map((i) => Number(i.position) || 0)) + 10;
      await check(
        db!.from('portal_onboarding_items').insert({
          client_id: clientId,
          label: v.text('label'),
          owner: v.text('owner'),
          category: v.text('category'),
          help_url: v.text('help_url'),
          detail: v.text('detail'),
          position,
        }),
      );
      return 'Step added.';
    },
  );
  const latest = state.definitions?.[0];
  const defs = form(
    [
      {
        name: 'icp',
        label: 'Ideal customer (ICP)',
        type: 'textarea',
        max: 4000,
      },
      {
        name: 'lead',
        label: 'What counts as a lead',
        type: 'textarea',
        max: 4000,
      },
      {
        name: 'qualified',
        label: 'What counts as qualified',
        type: 'textarea',
        max: 4000,
      },
      {
        name: 'meeting',
        label: 'What counts as a booked meeting',
        type: 'textarea',
        max: 4000,
      },
      {
        name: 'opportunity',
        label: 'What counts as an opportunity',
        type: 'textarea',
        max: 4000,
      },
      { name: 'agreed_on', label: 'Agreed on', type: 'date' },
      { name: 'agreed_by_name', label: 'Agreed by (client name)', max: 120 },
    ],
    'Publish new version',
    async (v) => {
      const { data } = await check(
        db!.rpc('portal_publish_definitions', {
          p_client_id: clientId,
          p_icp: v.text('icp'),
          p_lead: v.text('lead'),
          p_qualified: v.text('qualified'),
          p_meeting: v.text('meeting'),
          p_opportunity: v.text('opportunity'),
          p_agreed_on: v.text('agreed_on'),
          p_agreed_by_name: v.text('agreed_by_name'),
        }),
      );
      return `Definitions version ${data} published. Earlier versions stay on record.`;
    },
  );
  if (latest)
    queueMicrotask(() =>
      fillForm(
        defs,
        latest,
        {
          icp: (r) => s(r.icp),
          lead: (r) => s(r.lead_definition),
          qualified: (r) => s(r.qualified_definition),
          meeting: (r) => s(r.meeting_definition),
          opportunity: (r) => s(r.opportunity_definition),
          agreed_on: (r) => s(r.agreed_on),
          agreed_by_name: (r) => s(r.agreed_by_name),
        },
        false,
      ),
    );
  put(
    'onboarding',
    card('Onboarding checklist', list),
    card('Add a checklist step', add),
    card(
      latest
        ? `Agreed definitions (currently version ${latest.version})`
        : 'Agreed definitions',
      defs,
    ),
  );
}

// --- Team and roles --------------------------------------------------------------

function renderTeam() {
  const members = el('div', '', 'admin-stack');
  if (!(state.members ?? []).length)
    members.append(
      emptyNote('No client users yet. Invite them under Client access.'),
    );
  for (const m of state.members ?? []) {
    const select = el('select');
    select.setAttribute('aria-label', `Role for ${s(m.email)}`);
    for (const [value, text] of [
      ['admin', 'Client admin (can approve and act)'],
      ['viewer', 'Viewer (read-only)'],
    ])
      select.append(
        Object.assign(el('option', text), {
          value,
          selected: value === m.role,
        }),
      );
    const save = button(
      'Save role',
      () =>
        void run(save, 'Saving…', async () => {
          await check(
            db!.rpc('portal_set_member_role', {
              p_client_id: clientId,
              p_user_id: s(m.user_id),
              p_role: select.value,
            }),
          );
          return 'Role saved.';
        }),
    );
    const row = el('div', '', 'admin-item');
    const copy = el('div', '', 'admin-item-copy');
    copy.append(
      el('strong', s(m.email)),
      el('small', m.role === 'viewer' ? 'Viewer' : 'Client admin'),
    );
    row.append(copy, select, save);
    members.append(row);
  }
  const staff = el('div', '', 'admin-stack');
  if (!(state.staff ?? []).length)
    staff.append(emptyNote('No strategists or SDRs yet.'));
  for (const person of state.staff ?? []) {
    const assigned =
      Array.isArray(person.client_ids) && person.client_ids.includes(clientId);
    const row = el('div', '', 'admin-item');
    const copy = el('div', '', 'admin-item-copy');
    copy.append(
      el('strong', s(person.email)),
      el(
        'small',
        `${s(person.role).toUpperCase()} · ${assigned ? 'assigned to this client' : 'not on this client'}`,
      ),
    );
    const toggle = button(
      assigned ? 'Remove from this client' : 'Assign to this client',
      () =>
        void run(toggle, 'Saving…', async () => {
          await check(
            db!.rpc('portal_assign_staff', {
              p_email: s(person.email),
              p_client_id: clientId,
              p_assigned: !assigned,
            }),
          );
          return assigned
            ? 'Removed from this client.'
            : 'Assigned to this client.';
        }),
    );
    row.append(copy, toggle);
    staff.append(row);
  }
  const role = form(
    [
      {
        name: 'email',
        label: 'Email of an invited account',
        type: 'email',
        required: true,
        max: 254,
      },
      {
        name: 'role',
        label: 'Staff role',
        type: 'select',
        options: [
          ['strategist', 'Strategist (plans and publishes)'],
          ['sdr', 'SDR (meeting briefs and requests)'],
          ['', 'Remove staff access'],
        ],
      },
    ],
    'Save staff role',
    async (v) => {
      await check(
        db!.rpc('portal_set_staff', {
          p_email: v.text('email'),
          p_role: v.text('role'),
        }),
      );
      return v.text('role')
        ? 'Staff role saved. Assign them to clients below.'
        : 'Staff access removed.';
    },
  );
  put(
    'team',
    card('Client users for this workspace', members),
    card('Markevance staff', staff),
    card(
      'Give someone a staff role',
      el(
        'p',
        'Invite the person first (Client access), then give them a role here. Staff only see clients you assign them to.',
        'portal-muted',
      ),
      role,
    ),
  );
}

// --- Connections (Meta Ads, Google Ads, HubSpot, Brevo) -------------------------

const providerNames: Record<string, string> = {
  meta_ads: 'Meta Ads',
  google_ads: 'Google Ads',
  hubspot: 'HubSpot',
  brevo: 'Brevo',
};
let agency: { meta?: boolean; google?: boolean } = {};

async function syncFunction(body: Record<string, unknown>) {
  const { data, error } = await db!.functions.invoke('portal-sync', { body });
  if (error) {
    let message = 'The sync service could not be reached.';
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        const payload = await context.json();
        if (typeof payload.error === 'string') message = payload.error;
      } catch {
        /* keep the safe fallback */
      }
    }
    throw new Error(message);
  }
  return data as Record<string, unknown>;
}

function renderConnections() {
  const list = el('div', '', 'admin-stack');
  const items = state.integrations ?? [];
  if (!items.length)
    list.append(emptyNote('No tools connected for this client yet.'));
  for (const item of items) {
    const provider = s(item.provider);
    const row = el('div', '', 'admin-actions');
    const sync = button(
      'Sync now',
      () =>
        void run(sync, `Syncing ${providerNames[provider]}…`, async () => {
          const result = await syncFunction({
            action: 'sync',
            client_id: clientId,
            provider,
          });
          if (result.ok !== true)
            throw new Error(
              String(result.message ?? 'The sync did not finish.'),
            );
          return `${providerNames[provider]} synced.`;
        }),
    );
    const paused = item.status === 'paused';
    const pause = button(
      paused ? 'Resume' : 'Pause',
      () =>
        void run(pause, 'Saving…', async () => {
          await check(
            db!.rpc('portal_pause_integration', {
              p_client_id: clientId,
              p_provider: provider,
              p_paused: !paused,
            }),
          );
          return paused ? 'Sync resumed.' : 'Sync paused.';
        }),
    );
    const remove = button('Disconnect', () => {
      if (
        !confirm(
          `Disconnect ${providerNames[provider]}? Its stored key and all data synced from it will be deleted.`,
        )
      )
        return;
      void run(remove, 'Disconnecting…', async () => {
        await check(
          db!.rpc('portal_remove_integration', {
            p_client_id: clientId,
            p_provider: provider,
          }),
        );
        return `${providerNames[provider]} disconnected and its data removed.`;
      });
    });
    row.append(sync, pause, remove);
    const meta = [
      s(item.account_ref),
      pretty(item.status),
      item.last_synced_at
        ? `last synced ${when(item.last_synced_at)}`
        : 'not synced yet',
    ].join(' · ');
    const children: Node[] = [];
    if (item.last_error)
      children.push(
        el('p', `Last error: ${s(item.last_error)}`, 'portal-muted'),
      );
    children.push(row);
    list.append(
      details(
        providerNames[provider] ?? provider,
        meta,
        Boolean(item.last_error),
        ...children,
      ),
    );
  }
  const setup = el('p', '', 'portal-muted');
  setup.textContent = `Agency credentials: Meta Ads ${agency.meta ? 'ready' : 'not set up'}, Google Ads ${agency.google ? 'ready' : 'not set up'}. HubSpot and Brevo use a key per client, entered below. See portal/README.md, Connectors.`;
  const connect = form(
    [
      {
        name: 'provider',
        label: 'Tool',
        type: 'select',
        options: [
          ['meta_ads', 'Meta Ads'],
          ['google_ads', 'Google Ads'],
          ['hubspot', 'HubSpot CRM'],
          ['brevo', 'Brevo email'],
        ],
      },
      {
        name: 'account_ref',
        label: 'Account ID',
        required: true,
        max: 120,
        hint: 'Meta: act_1234567890 · Google Ads: 123-456-7890 · HubSpot: account ID · Brevo: a short label',
      },
      {
        name: 'pipeline_id',
        label: 'HubSpot pipeline ID (optional)',
        max: 64,
        hint: 'Leave empty for the default pipeline.',
      },
      {
        name: 'secret',
        label: 'Access token or API key (HubSpot, Brevo)',
        type: 'text',
        max: 400,
        hint: 'Stored encrypted. It is never shown again. Leave empty to keep the saved one.',
      },
    ],
    'Save connection',
    async (v) => {
      const provider = v.text('provider') ?? 'meta_ads';
      const settings: Record<string, string> = {};
      if (provider === 'hubspot' && v.text('pipeline_id'))
        settings.pipeline_id = v.text('pipeline_id')!;
      await check(
        db!.rpc('portal_save_integration', {
          p_client_id: clientId,
          p_provider: provider,
          p_account_ref: v.text('account_ref'),
          p_settings: settings,
          p_secret: v.text('secret'),
        }),
      );
      return `${providerNames[provider]} saved. Use Sync now to test it.`;
    },
  );
  const secretField = connect.elements.namedItem(
    'secret',
  ) as HTMLInputElement | null;
  if (secretField) {
    secretField.type = 'password';
    secretField.autocomplete = 'off';
    secretField.spellcheck = false;
  }
  put(
    'tools',
    card('Connected tools', setup, list),
    card('Connect a tool', connect),
  );
}

// --- Loading -------------------------------------------------------------------

function renderAll() {
  document
    .querySelectorAll<HTMLElement>('[data-delivery-admin-off]')
    .forEach((note) => (note.hidden = available));
  document
    .querySelectorAll<HTMLElement>('[data-delivery-admin]')
    .forEach((part) => (part.hidden = !available));
  if (!available) return;
  renderLeads();
  if (!clientId) {
    for (const name of [
      'meetings',
      'numbers',
      'monthly',
      'approvals',
      'requests',
      'onboarding',
      'team',
    ])
      put(name, emptyNote('Choose or add a client first.'));
    return;
  }
  renderMeetings();
  renderNumbers();
  renderMonthly();
  renderApprovals();
  renderRequests();
  renderOnboarding();
  renderTeam();
  renderConnections();
}

async function load() {
  if (!db) return;
  const probe = await db
    .from('portal_leads')
    .select('*')
    .order('received_on', { ascending: false })
    .limit(500);
  if (probe.error) {
    available =
      !/PGRST205|42P01/.test(probe.error.code ?? '') &&
      !/does not exist|schema cache/i.test(probe.error.message);
    if (!available) {
      renderAll();
      return;
    }
    throw probe.error;
  }
  available = true;
  const next: Record<string, Row[]> = { leads: probe.data ?? [] };
  if (clientId) {
    const scoped = (
      table: string,
      columns: string,
      order: string,
      ascending = false,
    ) =>
      readPortalRows<Row>((from, to) =>
        db
          .from(table)
          .select(columns)
          .eq('client_id', clientId)
          .order(order, { ascending })
          .range(from, to),
      );
    const [
      meetings,
      metrics,
      reports,
      documents,
      approvals,
      requests,
      comments,
      onboarding,
      definitions,
      memberRows,
      roles,
      staff,
    ] = await Promise.all([
      scoped('portal_meetings', '*', 'scheduled_at'),
      scoped('portal_monthly_metrics', '*', 'month'),
      scoped('portal_reports', '*', 'period_end'),
      scoped('portal_documents', '*', 'created_at'),
      scoped('portal_approvals', '*', 'created_at'),
      scoped('portal_requests', '*', 'created_at'),
      scoped(
        'portal_comments',
        'id,subject_type,subject_id,body,created_at',
        'created_at',
        true,
      ),
      scoped('portal_onboarding_items', '*', 'position', true),
      scoped('portal_definitions', '*', 'version'),
      check(db.rpc('portal_list_members').eq('client_id', clientId)),
      check(
        db
          .from('portal_memberships')
          .select('user_id,role')
          .eq('client_id', clientId),
      ),
      check(db.rpc('portal_list_staff')),
    ]);
    const integrations = await db
      .from('portal_integrations')
      .select('provider,account_ref,settings,status,last_synced_at,last_error')
      .eq('client_id', clientId)
      .order('provider');
    // Before phase 3 is applied the table is missing; the section then stays empty.
    next.integrations = integrations.error
      ? []
      : ((integrations.data ?? []) as Row[]);
    if (!integrations.error)
      agency = (await syncFunction({ action: 'status' }).catch(
        () => ({}),
      )) as typeof agency;
    const roleOf = new Map(
      (roles.data ?? []).map((r: Row) => [s(r.user_id), s(r.role)]),
    );
    Object.assign(next, {
      meetings,
      metrics,
      reports,
      documents,
      approvals,
      requests,
      comments,
      onboarding,
      definitions,
      members: ((memberRows.data ?? []) as Row[]).map((m) => ({
        ...m,
        role: roleOf.get(s(m.user_id)) || 'admin',
      })),
      staff: (staff.data ?? []) as Row[],
    });
  }
  state = next;
  renderAll();
}

document.addEventListener('portal-admin:loaded', (event) => {
  clientId = (event as CustomEvent<{ clientId: string }>).detail.clientId ?? '';
  void load().catch((error) => notify(friendly(error), true));
});
