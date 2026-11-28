import {
  deliveryActions,
  type Approval,
  type DeliveryData,
  type Meeting,
  type MeetingOutcome,
} from '../../lib/portal/delivery.ts';

// Renders the delivery sections (pipeline, meetings, onboarding, approvals,
// requests, reports and files, agreed definitions). All text goes through
// textContent; links are only ever validated https URLs or signed file URLs.

interface Context {
  clientId: string;
  demo: boolean;
  reload: () => Promise<void>;
}
let data: DeliveryData | null = null;
let context: Context | null = null;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function slot(name: string) {
  return document.querySelector<HTMLElement>(`[data-delivery="${name}"]`);
}
function fill(name: string, ...children: Node[]) {
  const target = slot(name);
  if (target) target.replaceChildren(...children);
}
function empty(text: string) {
  return el('p', 'portal-muted delivery-empty', text);
}
const kathmandu = { timeZone: 'Asia/Kathmandu' } as const;
function day(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...kathmandu,
  }).format(new Date(value.length === 10 ? `${value}T00:00:00Z` : value));
}
function dateTime(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    ...kathmandu,
  }).format(new Date(value));
}
function month(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}
const count = (value: number) => new Intl.NumberFormat('en-IN').format(value);
const canAct = () => data?.role === 'admin';
const labels: Record<string, string> = {
  booked: 'Booked',
  rescheduled: 'Rescheduled',
  cancelled: 'Cancelled',
  attended: 'Attended',
  no_show: 'No-show',
  opportunity: 'Opportunity',
  not_fit: 'Not a fit',
  pending: 'Waiting for you',
  approved: 'Approved',
  changes_requested: 'Changes requested',
  open: 'Open',
  in_progress: 'In progress',
  waiting_on_client: 'Waiting on you',
  done: 'Done',
  closed: 'Closed',
  ad_creative: 'Ad creative',
  landing_page: 'Landing page',
  email_sequence: 'Email sequence',
  linkedin_sequence: 'LinkedIn sequence',
  content: 'Content',
  proposal: 'Proposal',
  scope: 'Scope',
  contract: 'Contract',
  invoice: 'Invoice',
  brand_asset: 'Brand asset',
  other: 'Other',
};
const label = (key: string) => labels[key] ?? key;

function announce(message: string) {
  const live = document.querySelector<HTMLElement>('[data-delivery-live]');
  if (live) live.textContent = message;
}
// Runs a client action, then reloads from the database so the page shows the
// saved state. In the sample workspace the change is applied locally only.
async function act(
  button: HTMLButtonElement,
  run: () => Promise<unknown>,
  sample: () => void,
  done: string,
) {
  if (!context) return;
  const buttons = button
    .closest('[data-action-group]')
    ?.querySelectorAll('button') ?? [button];
  buttons.forEach((item) => (item.disabled = true));
  try {
    if (context.demo) {
      sample();
      render();
      announce(`${done} Sample workspace: nothing is saved.`);
      return;
    }
    await run();
    announce(done);
    await context.reload();
  } catch (error) {
    announce(
      error instanceof Error
        ? error.message
        : 'That change could not be saved.',
    );
    buttons.forEach((item) => (item.disabled = false));
  }
}
function button(text: string, className = 'portal-small-button') {
  const node = el('button', className, text);
  node.type = 'button';
  return node;
}
async function openFile(path: string, trigger: HTMLButtonElement) {
  if (context?.demo) {
    announce('Sample workspace: files open in a real workspace.');
    return;
  }
  trigger.disabled = true;
  try {
    const url = await deliveryActions.fileUrl(path);
    const link = el('a');
    link.href = url;
    link.rel = 'noopener noreferrer';
    link.click();
  } catch (error) {
    announce(
      error instanceof Error ? error.message : 'This file is not available.',
    );
  } finally {
    trigger.disabled = false;
  }
}

// --- Funnel -----------------------------------------------------------------

function funnelCards() {
  const latest = data?.metrics[0];
  if (!latest)
    return [
      empty(
        'Your monthly pipeline numbers appear here once the first month is published.',
      ),
    ];
  const steps: [string, number][] = [
    ['Leads', latest.leads],
    ['Qualified', latest.qualified],
    ['Meetings booked', latest.booked],
    ['Meetings attended', latest.attended],
    ['Opportunities', latest.opportunities],
  ];
  const list = el('dl', 'delivery-funnel');
  for (const [name, value] of steps) {
    const item = el('div');
    item.append(el('dt', '', name), el('dd', '', count(value)));
    list.append(item);
  }
  return [el('p', 'portal-kicker', month(latest.month)), list];
}
function funnelHistory() {
  if (!data?.metrics.length) return [];
  const wrap = el('div', 'portal-table-wrap');
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', 'Pipeline by month');
  const table = el('table', 'portal-table');
  const head = el('tr');
  for (const name of [
    'Month',
    'Leads',
    'Qualified',
    'Booked',
    'Attended',
    'Opportunities',
    'Ad spend',
  ])
    head.append(Object.assign(el('th', '', name), { scope: 'col' }));
  const body = el('tbody');
  for (const row of data.metrics) {
    const tr = el('tr');
    for (const cell of [
      month(row.month),
      count(row.leads),
      count(row.qualified),
      count(row.booked),
      count(row.attended),
      count(row.opportunities),
      row.adSpend == null ? '—' : `${row.currency} ${count(row.adSpend)}`,
    ])
      tr.append(el('td', '', cell));
    body.append(tr);
  }
  const thead = el('thead');
  thead.append(head);
  table.append(thead, body);
  wrap.append(table);
  return [
    wrap,
    el(
      'p',
      'portal-card-note',
      'Ad spend is paid to the ad platforms and is separate from Markevance fees. Booked, attended and opportunity are counted separately.',
    ),
  ];
}

// --- Needs your action ---------------------------------------------------

function needsAction() {
  if (!data) return [];
  const now = Date.now();
  const items: [string, string][] = [];
  const pending = data.approvals.filter(
    (item) => item.status === 'pending',
  ).length;
  if (pending)
    items.push([
      `${pending} item${pending > 1 ? 's' : ''} waiting for your approval`,
      '#approvals',
    ]);
  const outcomes = data.meetings.filter(
    (item) =>
      ['booked', 'rescheduled'].includes(item.status) &&
      Date.parse(item.scheduledAt) < now,
  ).length;
  if (outcomes)
    items.push([
      `Tell us how ${outcomes} past meeting${outcomes > 1 ? 's' : ''} went`,
      '#pipeline',
    ]);
  const steps = data.onboarding.filter(
    (item) => item.owner === 'client' && !item.done,
  ).length;
  if (steps)
    items.push([
      `${steps} onboarding step${steps > 1 ? 's' : ''} for your team`,
      '#onboarding',
    ]);
  const waiting = data.requests.filter(
    (item) => item.status === 'waiting_on_client',
  ).length;
  if (waiting)
    items.push([
      `${waiting} request${waiting > 1 ? 's' : ''} waiting on you`,
      '#requests',
    ]);
  if (!items.length) return [empty('Nothing needs you right now.')];
  const list = el('ul', 'delivery-actions');
  for (const [text, href] of items) {
    const link = el('a', '', text);
    link.href = href;
    const li = el('li');
    li.append(link);
    list.append(li);
  }
  return [list];
}

// --- Meetings -----------------------------------------------------------------

function meetingCard(meeting: Meeting) {
  const card = el('details', 'delivery-item');
  const summary = el('summary');
  summary.append(
    el(
      'span',
      'delivery-item-title',
      `${meeting.accountName} · ${meeting.contactName}`,
    ),
    el(
      'span',
      `delivery-status status-${meeting.status}`,
      label(meeting.status),
    ),
    el('span', 'delivery-item-meta', dateTime(meeting.scheduledAt)),
  );
  card.append(summary);
  const brief = el('dl', 'delivery-brief');
  const rows: [string, string | null][] = [
    ['Account', meeting.accountDetails],
    [
      'Contact',
      [meeting.contactRole, meeting.contactEmail, meeting.contactPhone]
        .filter(Boolean)
        .join(' · ') || null,
    ],
    ['Source', meeting.source],
    ['Why now', meeting.whyNow],
    ['Need', meeting.need],
    ['Budget', meeting.budget],
    ['Authority', meeting.authority],
    ['Timeline', meeting.timeline],
    ['Context', meeting.context],
    ['Your owner', meeting.clientOwner],
    ['Outcome note', meeting.outcomeNote],
  ];
  for (const [term, value] of rows) {
    if (!value) continue;
    const row = el('div');
    row.append(el('dt', '', term), el('dd', '', value));
    brief.append(row);
  }
  if (meeting.meetingLink) {
    const row = el('div');
    const link = el('a', '', 'Join link');
    link.href = meeting.meetingLink;
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    const dd = el('dd');
    dd.append(link);
    row.append(el('dt', '', 'Meeting'), dd);
    brief.append(row);
  }
  card.append(brief);
  const open =
    ['booked', 'rescheduled'].includes(meeting.status) &&
    Date.parse(meeting.scheduledAt) < Date.now();
  if (open && canAct()) {
    const group = el('div', 'delivery-form');
    group.dataset.actionGroup = '';
    const note = el('input');
    const noteId = `outcome-${meeting.id}`;
    note.id = noteId;
    note.maxLength = 1000;
    note.placeholder = 'Optional note for your Markevance team';
    const noteLabel = el('label', 'sr-only', 'Outcome note');
    noteLabel.htmlFor = noteId;
    const row = el('div', 'delivery-buttons');
    const outcomes: [MeetingOutcome, string][] = [
      ['attended', 'Attended'],
      ['no_show', 'No-show'],
      ['opportunity', 'Became an opportunity'],
      ['not_fit', 'Not a fit'],
    ];
    for (const [value, text] of outcomes) {
      const choice = button(text);
      choice.addEventListener('click', () =>
        act(
          choice,
          () =>
            deliveryActions.recordOutcome(meeting.id, value, note.value.trim()),
          () => {
            meeting.status = value;
            meeting.outcomeNote = note.value.trim() || null;
          },
          'Meeting outcome saved.',
        ),
      );
      row.append(choice);
    }
    group.append(
      el('p', 'delivery-prompt', 'How did this meeting go?'),
      noteLabel,
      note,
      row,
    );
    card.append(group);
  }
  return card;
}
function meetings() {
  if (!data?.meetings.length)
    return [
      empty('Booked meetings and their briefs appear here once published.'),
    ];
  const now = Date.now();
  const upcoming = data.meetings
    .filter((item) => Date.parse(item.scheduledAt) >= now)
    .reverse();
  const past = data.meetings.filter(
    (item) => Date.parse(item.scheduledAt) < now,
  );
  const out: Node[] = [];
  if (upcoming.length)
    out.push(
      el('h3', 'portal-subheading', 'Upcoming'),
      ...upcoming.map(meetingCard),
    );
  if (past.length)
    out.push(
      el('h3', 'portal-subheading', 'Past meetings'),
      ...past.map(meetingCard),
    );
  return out;
}

// --- Onboarding ------------------------------------------------------------

function onboarding() {
  if (!data?.onboarding.length)
    return [empty('Your onboarding checklist appears here after kickoff.')];
  const done = data.onboarding.filter((item) => item.done).length;
  const progress = el('progress', 'delivery-progress');
  progress.max = data.onboarding.length;
  progress.value = done;
  progress.setAttribute(
    'aria-label',
    `${done} of ${data.onboarding.length} steps complete`,
  );
  const list = el('ul', 'delivery-checklist');
  for (const item of data.onboarding) {
    const li = el('li');
    const id = `onboarding-${item.id}`;
    const box = el('input');
    box.type = 'checkbox';
    box.id = id;
    box.checked = item.done;
    box.disabled = !(item.owner === 'client' && canAct());
    const text = el('label', '', item.label);
    text.htmlFor = id;
    li.append(
      box,
      text,
      el(
        'span',
        'delivery-owner',
        item.owner === 'client' ? 'Your team' : 'Markevance',
      ),
    );
    if (item.detail) li.append(el('p', 'portal-card-note', item.detail));
    if (item.helpUrl) {
      const help = el('a', '', 'How to do this');
      help.href = item.helpUrl;
      help.rel = 'noopener noreferrer';
      help.target = '_blank';
      li.append(help);
    }
    box.addEventListener('change', () => {
      const wrapper = el('button');
      wrapper.disabled = true;
      box.disabled = true;
      void act(
        wrapper,
        () => deliveryActions.setOnboardingDone(item.id, box.checked),
        () => (item.done = box.checked),
        box.checked ? 'Step marked done.' : 'Step reopened.',
      ).finally(() => (box.disabled = !(item.owner === 'client' && canAct())));
    });
    list.append(li);
  }
  return [
    el('p', 'portal-kicker', `${done} of ${data.onboarding.length} complete`),
    progress,
    list,
  ];
}

// --- Approvals and comments -------------------------------------------------

function commentThread(type: 'approval' | 'request', id: string) {
  const wrap = el('div', 'delivery-thread');
  const notes =
    data?.comments.filter(
      (item) => item.subjectType === type && item.subjectId === id,
    ) ?? [];
  if (notes.length) {
    const list = el('ol', 'delivery-comments');
    for (const note of notes) {
      const li = el('li');
      li.append(
        el(
          'span',
          'delivery-item-meta',
          `${note.mine ? 'You' : 'Markevance or your team'} · ${dateTime(note.createdAt)}`,
        ),
        el('p', '', note.body),
      );
      list.append(li);
    }
    wrap.append(list);
  }
  if (canAct()) {
    const form = el('form', 'delivery-form');
    form.dataset.actionGroup = '';
    const fieldId = `comment-${type}-${id}`;
    const fieldLabel = el('label', 'sr-only', 'Add a comment');
    fieldLabel.htmlFor = fieldId;
    const field = el('textarea');
    field.id = fieldId;
    field.rows = 2;
    field.maxLength = 4000;
    field.required = true;
    field.placeholder = 'Add a comment';
    const send = button('Post comment');
    send.type = 'submit';
    form.append(fieldLabel, field, send);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const body = field.value.trim();
      if (!body) return;
      void act(
        send,
        () => deliveryActions.addComment(type, id, body),
        () => {
          data?.comments.push({
            id: crypto.randomUUID(),
            subjectType: type,
            subjectId: id,
            body,
            mine: true,
            createdAt: new Date().toISOString(),
          });
        },
        'Comment posted.',
      );
    });
    wrap.append(form);
  }
  return wrap;
}
function approvalCard(item: Approval) {
  const card = el('details', 'delivery-item');
  card.open = item.status === 'pending';
  const summary = el('summary');
  summary.append(
    el('span', 'delivery-item-title', item.title),
    el('span', `delivery-status status-${item.status}`, label(item.status)),
    el(
      'span',
      'delivery-item-meta',
      `${label(item.kind)}${item.dueOn ? ` · due ${day(item.dueOn)}` : ''}`,
    ),
  );
  card.append(summary);
  if (item.description) card.append(el('p', '', item.description));
  const links = el('div', 'delivery-buttons');
  if (item.previewUrl) {
    const link = el('a', 'portal-small-button', 'Open preview ↗');
    link.href = item.previewUrl;
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    links.append(link);
  }
  if (item.filePath) {
    const file = button('Download file ↓');
    file.addEventListener('click', () => openFile(item.filePath!, file));
    links.append(file);
  }
  if (links.childElementCount) card.append(links);
  if (item.decisionNote)
    card.append(el('p', 'portal-card-note', `Your note: ${item.decisionNote}`));
  if (item.status === 'pending' && canAct()) {
    const group = el('div', 'delivery-form');
    group.dataset.actionGroup = '';
    const noteId = `decision-${item.id}`;
    const noteLabel = el('label', '', 'Note (needed if you request changes)');
    noteLabel.htmlFor = noteId;
    const note = el('textarea');
    note.id = noteId;
    note.rows = 2;
    note.maxLength = 2000;
    const row = el('div', 'delivery-buttons');
    const approve = button('Approve', 'portal-small-button delivery-primary');
    const change = button('Request changes');
    approve.addEventListener('click', () =>
      act(
        approve,
        () =>
          deliveryActions.decideApproval(
            item.id,
            'approved',
            note.value.trim(),
          ),
        () => {
          item.status = 'approved';
          item.decisionNote = note.value.trim() || null;
        },
        'Approved.',
      ),
    );
    change.addEventListener('click', () => {
      if (!note.value.trim()) {
        announce('Say what should change before requesting changes.');
        note.focus();
        return;
      }
      void act(
        change,
        () =>
          deliveryActions.decideApproval(
            item.id,
            'changes_requested',
            note.value.trim(),
          ),
        () => {
          item.status = 'changes_requested';
          item.decisionNote = note.value.trim();
        },
        'Change request sent.',
      );
    });
    row.append(approve, change);
    group.append(noteLabel, note, row);
    card.append(group);
  }
  card.append(commentThread('approval', item.id));
  return card;
}
function approvals() {
  if (!data?.approvals.length)
    return [
      empty(
        'Ads, landing pages and sequences that need your sign-off appear here.',
      ),
    ];
  const pending = data.approvals.filter((item) => item.status === 'pending');
  const rest = data.approvals.filter((item) => item.status !== 'pending');
  const out: Node[] = [];
  if (pending.length)
    out.push(
      el('h3', 'portal-subheading', 'Waiting for you'),
      ...pending.map(approvalCard),
    );
  if (rest.length)
    out.push(
      el('h3', 'portal-subheading', 'Decided'),
      ...rest.map(approvalCard),
    );
  return out;
}

// --- Requests --------------------------------------------------------------

function requestForm() {
  if (!canAct() || !context) return [];
  const form = el('form', 'delivery-form delivery-request-form');
  form.dataset.actionGroup = '';
  const fields: [string, HTMLElement][] = [];
  const title = el('input');
  title.required = true;
  title.maxLength = 160;
  const body = el('textarea');
  body.rows = 3;
  body.maxLength = 4000;
  const priority = el('select');
  for (const [value, text] of [
    ['normal', 'Normal'],
    ['high', 'Urgent'],
    ['low', 'Whenever possible'],
  ])
    priority.append(Object.assign(el('option', '', text), { value }));
  fields.push(
    ['What do you need?', title],
    ['Details', body],
    ['Priority', priority],
  );
  for (const [text, field] of fields) {
    const wrap = el('label', 'delivery-field');
    wrap.append(el('span', '', text), field);
    form.append(wrap);
  }
  const send = button('Send request', 'portal-small-button delivery-primary');
  send.type = 'submit';
  form.append(send);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!title.value.trim()) return;
    void act(
      send,
      () =>
        deliveryActions.createRequest(
          context!.clientId,
          title.value.trim(),
          body.value.trim(),
          priority.value,
        ),
      () => {
        data?.requests.unshift({
          id: crypto.randomUUID(),
          title: title.value.trim(),
          body: body.value.trim() || null,
          priority: priority.value as 'normal',
          status: 'open',
          createdAt: new Date().toISOString(),
        });
      },
      'Request sent to your Markevance team.',
    );
  });
  return [form];
}
function requests() {
  if (!data?.requests.length) return [empty('No requests yet.')];
  return data.requests.map((item) => {
    const card = el('details', 'delivery-item');
    card.open = item.status === 'waiting_on_client';
    const summary = el('summary');
    summary.append(
      el('span', 'delivery-item-title', item.title),
      el('span', `delivery-status status-${item.status}`, label(item.status)),
      el(
        'span',
        'delivery-item-meta',
        `${item.priority === 'high' ? 'Urgent · ' : ''}${day(item.createdAt)}`,
      ),
    );
    card.append(summary);
    if (item.body) card.append(el('p', '', item.body));
    if (canAct() && !['done', 'closed'].includes(item.status)) {
      const group = el('div', 'delivery-buttons');
      group.dataset.actionGroup = '';
      const close = button('Close request');
      close.addEventListener('click', () =>
        act(
          close,
          () => deliveryActions.closeRequest(item.id),
          () => (item.status = 'closed'),
          'Request closed.',
        ),
      );
      group.append(close);
      card.append(group);
    }
    card.append(commentThread('request', item.id));
    return card;
  });
}

// --- Reports, files and definitions ----------------------------------------------------

function reportSummaries() {
  if (!data?.reports.length)
    return [empty('Monthly reports appear here once published.')];
  return data.reports.map((report) => {
    const card = el('details', 'delivery-item');
    card.open = report === data!.reports[0];
    const summary = el('summary');
    summary.append(
      el('span', 'delivery-item-title', report.title),
      el(
        'span',
        'delivery-item-meta',
        `${day(report.periodStart)} – ${day(report.periodEnd)}`,
      ),
    );
    card.append(summary);
    const list = el('dl', 'delivery-brief');
    const parts: [string, string | null][] = [
      ['What happened', report.whatHappened],
      ['Why', report.whyItHappened],
      ['What we learned', report.whatWeLearned],
      ['What changes', report.whatChanges],
      ['What we need from you', report.needsFromClient],
    ];
    for (const [term, value] of parts) {
      if (!value) continue;
      const row = el('div');
      row.append(el('dt', '', term), el('dd', '', value));
      list.append(row);
    }
    card.append(list);
    if (report.filePath) {
      const file = button('Download full report ↓');
      file.addEventListener('click', () => openFile(report.filePath!, file));
      card.append(file);
    }
    return card;
  });
}
function documents() {
  if (!data?.documents.length)
    return [
      empty('Proposals, contracts and invoices shared with you appear here.'),
    ];
  const list = el('ul', 'delivery-files');
  for (const doc of data.documents) {
    const li = el('li');
    const open = button('Download ↓');
    open.setAttribute('aria-label', `Download ${doc.title}`);
    open.addEventListener('click', () => openFile(doc.filePath, open));
    li.append(
      el('span', 'delivery-item-title', doc.title),
      el(
        'span',
        'delivery-item-meta',
        `${label(doc.kind)} · ${day(doc.createdAt)}`,
      ),
      open,
    );
    list.append(li);
  }
  return [list];
}
function definitions() {
  const def = data?.definitions;
  if (!def)
    return [
      empty('Your agreed ICP and lead definitions appear here after kickoff.'),
    ];
  const list = el('dl', 'delivery-brief');
  const rows: [string, string | null][] = [
    ['Ideal customer', def.icp],
    ['Lead', def.lead],
    ['Qualified lead', def.qualified],
    ['Booked meeting', def.meeting],
    ['Opportunity', def.opportunity],
  ];
  for (const [term, value] of rows) {
    if (!value) continue;
    const row = el('div');
    row.append(el('dt', '', term), el('dd', '', value));
    list.append(row);
  }
  const agreed = [
    def.agreedOn ? `Agreed ${day(def.agreedOn)}` : null,
    def.agreedByName ? `by ${def.agreedByName}` : null,
  ]
    .filter(Boolean)
    .join(' ');
  return [
    el(
      'p',
      'portal-kicker',
      `Version ${def.version}${agreed ? ` · ${agreed}` : ''}`,
    ),
    list,
  ];
}

function render() {
  if (!data) return;
  // The dashboard's section switcher reads this to show the right panels.
  document.documentElement.dataset.delivery = data.available ? 'on' : 'off';
  const pending = data.approvals.filter(
    (item) => item.status === 'pending',
  ).length;
  document
    .querySelectorAll<HTMLElement>('[data-count="approvals"]')
    .forEach((badge) => {
      badge.textContent = pending ? String(pending) : '';
      badge.hidden = !pending;
    });
  if (!data.available) return;
  fill('funnel-overview', ...funnelCards());
  fill('actions', ...needsAction());
  fill('funnel', ...funnelCards());
  fill('funnel-history', ...funnelHistory());
  fill('meetings', ...meetings());
  fill('onboarding', ...onboarding());
  fill('approvals', ...approvals());
  fill('request-form', ...requestForm());
  fill('requests', ...requests());
  fill('reports', ...reportSummaries());
  fill('documents', ...documents());
  fill('definitions', ...definitions());
  const viewer = document.querySelector<HTMLElement>('[data-viewer-note]');
  if (viewer) viewer.hidden = data.role !== 'viewer';
}

export function renderDelivery(next: DeliveryData, nextContext: Context) {
  data = next;
  context = nextContext;
  render();
}
