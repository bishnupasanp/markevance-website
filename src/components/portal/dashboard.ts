import { sampleSnapshot, sampleWorkspace } from '../../data/portal-demo.ts';
import { sampleDelivery } from '../../data/portal-delivery-demo.ts';
import { emptyDelivery, loadDelivery } from '../../lib/portal/delivery.ts';
import { renderDelivery } from './delivery-ui.ts';
import {
  loadClientWorkspace,
  portalClient,
  isPortalAdmin,
  signOutPortal,
} from '../../lib/portal/client.ts';
import {
  csvCell,
  percentageChange,
  type PortalSection,
  type PortalSnapshot,
  type PortalWorkspace,
} from '../../lib/portal/model.ts';

const demo = new URLSearchParams(location.search).get('demo') === '1';
const main = document.querySelector<HTMLElement>('#portal-main')!;
const content = document.querySelector<HTMLElement>('[data-portal-content]')!;
const status = document.querySelector<HTMLElement>('[data-portal-status]')!;
const period = document.querySelector<HTMLSelectElement>('#portal-period')!;
const taskFilter =
  document.querySelector<HTMLSelectElement>('[data-task-filter]')!;
const daySlider = document.querySelector<HTMLInputElement>('#chart-day')!;
const sectionCopy: Record<PortalSection, [string, string, string]> = {
  overview: [
    'Overview',
    'Workspace overview',
    'What needs you, this month’s pipeline and the latest website figures.',
  ],
  pipeline: [
    'Pipeline',
    'Pipeline and meetings',
    'Monthly funnel numbers and the brief for every meeting we book for your team.',
  ],
  approvals: [
    'Approvals',
    'Approvals',
    'Review ads, landing pages and sequences before they go live.',
  ],
  requests: [
    'Requests',
    'Requests',
    'Ask your Markevance team for changes and follow the conversation in one place.',
  ],
  onboarding: [
    'Onboarding',
    'Onboarding checklist',
    'The access and decisions needed to get your growth system running.',
  ],
  performance: [
    'Performance',
    'Website performance',
    'Compare visits, acquisition channels and enquiries across reporting periods.',
  ],
  work: [
    'Work plan',
    'Project work plan',
    'See what’s in progress, what’s coming up and what your team has completed.',
  ],
  reports: [
    'Reports',
    'Reports and files',
    'Monthly reports, shared documents and the website report for the selected period.',
  ],
  workspace: [
    'Workspace',
    'Workspace details',
    'Your business details, agreed definitions, account access and reporting connections.',
  ],
};
let workspace: PortalWorkspace | null = null;
let snapshot: PortalSnapshot | null = null;
let tasks: PortalSnapshot['tasks'] = [];
let loadVersion = 0;

function write(selector: string, value: string) {
  document.querySelectorAll<HTMLElement>(selector).forEach((element) => {
    element.textContent = value;
  });
}
function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag);
  result.className = className;
  result.textContent = text;
  return result;
}
function svgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string>,
): SVGElementTagNameMap[K] {
  const result = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes))
    result.setAttribute(name, value);
  return result;
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}
function formatNumber(value: number, maximumFractionDigits = 1) {
  return new Intl.NumberFormat('en', { maximumFractionDigits }).format(value);
}
function changeLabel(value: number | null) {
  return value === null
    ? 'No previous baseline'
    : `${value >= 0 ? '+' : ''}${value.toFixed(1)}% vs previous period`;
}

let activeSection: PortalSection = 'overview';
const deliveryOn = () => document.documentElement.dataset.delivery === 'on';
function setSection(section: PortalSection) {
  activeSection = section;
  document.querySelector<HTMLElement>('[data-period-controls]')!.hidden = ![
    'overview',
    'performance',
    'reports',
  ].includes(section);
  const [label, title, intro] = sectionCopy[section];
  write('[data-section-breadcrumb]', label);
  write('[data-section-title]', title);
  write('[data-section-intro]', intro);
  document
    .querySelectorAll<HTMLAnchorElement>('[data-section]')
    .forEach((button) => {
      if (button.dataset.section === section)
        button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach((panel) => {
    panel.hidden =
      !panel.dataset.panel?.split(' ').includes(section) ||
      (panel.hasAttribute('data-needs-report') && !snapshot) ||
      (panel.hasAttribute('data-needs-traffic') &&
        (!snapshot || snapshot.trafficAvailable === false)) ||
      (panel.hasAttribute('data-awaiting-report') && Boolean(snapshot)) ||
      (panel.hasAttribute('data-delivery-content') && !deliveryOn()) ||
      (panel.hasAttribute('data-delivery-unavailable') && deliveryOn());
  });
}
function readSection() {
  const hash = location.hash.slice(1);
  if (!hash) return 'overview';
  return Object.hasOwn(sectionCopy, hash) ? (hash as PortalSection) : null;
}
setSection(readSection() ?? 'overview');
window.addEventListener('hashchange', () => {
  const section = readSection();
  if (!section || section === activeSection) return;
  setSection(section);
  main.focus();
});

function renderMetrics(data: PortalSnapshot) {
  const container = document.querySelector('[data-metrics]')!;
  const report = document.querySelector('[data-report-metrics]')!;
  container.replaceChildren();
  report.replaceChildren();
  for (const metric of data.metrics) {
    const card = element('article', 'portal-metric');
    const formatValue = (amount: number) =>
      metric.unit === 'percent'
        ? `${formatNumber(amount, 2)}%`
        : formatNumber(amount);
    const value = formatValue(metric.value);
    const change =
      metric.unit === 'percent'
        ? `${metric.value - metric.previous >= 0 ? '+' : ''}${(metric.value - metric.previous).toFixed(2)} percentage points`
        : changeLabel(percentageChange(metric.value, metric.previous));
    card.append(
      element('h2', '', metric.label),
      element('strong', 'portal-metric-value', value),
      element('span', 'portal-metric-change', change),
    );
    container.append(card);
    const reportRow = element('tr');
    const label = element('th', '', metric.label);
    label.scope = 'row';
    reportRow.append(
      label,
      element('td', '', value),
      element('td', '', formatValue(metric.previous)),
    );
    report.append(reportRow);
  }
}
function renderChart(data: PortalSnapshot) {
  const width = 620;
  const height = 220;
  const maximum = Math.max(
    1,
    ...data.daily.flatMap((day) => [day.visits, day.previous]),
  );
  const x = (index: number) =>
    42 + index * ((width - 56) / (data.daily.length - 1));
  const y = (value: number) => 16 + (1 - value / maximum) * (height - 50);
  const graph = svgElement('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': `Daily website visits from ${data.periodStart} to ${data.periodEnd}, compared with the previous period. Use the day control below for exact values.`,
  });
  for (let index = 0; index < 4; index++) {
    const value = (maximum * index) / 3;
    graph.append(
      svgElement('line', {
        x1: '42',
        x2: String(width - 14),
        y1: String(y(value)),
        y2: String(y(value)),
        class: 'chart-gridline',
      }),
    );
    const label = svgElement('text', {
      x: '31',
      y: String(y(value) + 4),
      'text-anchor': 'end',
      class: 'chart-axis',
    });
    label.textContent = formatNumber(Math.round(value));
    graph.append(label);
  }
  const current = data.daily
    .map((day, index) => `${x(index)},${y(day.visits)}`)
    .join(' ');
  const previous = data.daily
    .map((day, index) => `${x(index)},${y(day.previous)}`)
    .join(' ');
  graph.append(
    svgElement('polygon', {
      points: `42,${height - 34} ${current} ${width - 14},${height - 34}`,
      class: 'chart-area',
    }),
  );
  graph.append(
    svgElement('polyline', { points: previous, class: 'chart-line-previous' }),
  );
  graph.append(
    svgElement('polyline', { points: current, class: 'chart-line-current' }),
  );
  for (const index of [
    0,
    Math.floor(data.daily.length / 2),
    data.daily.length - 1,
  ]) {
    const label = svgElement('text', {
      x: String(x(index)),
      y: String(height - 7),
      'text-anchor':
        index === 0
          ? 'start'
          : index === data.daily.length - 1
            ? 'end'
            : 'middle',
      class: 'chart-axis',
    });
    label.textContent = formatDate(data.daily[index]!.date);
    graph.append(label);
  }
  const marker = svgElement('g', { 'aria-hidden': 'true' });
  const guide = svgElement('line', {
    class: 'chart-guide',
    y1: '16',
    y2: String(height - 34),
  });
  const dot = svgElement('circle', { class: 'chart-selected', r: '4' });
  marker.append(guide, dot);
  graph.append(marker);
  document.querySelector('[data-chart]')!.replaceChildren(graph);
  const inspectDay = () => {
    const index = Number(daySlider.value);
    const day = data.daily[index];
    if (!day) return;
    const position = String(x(index));
    guide.setAttribute('x1', position);
    guide.setAttribute('x2', position);
    dot.setAttribute('cx', position);
    dot.setAttribute('cy', String(y(day.visits)));
    const description = `${formatDate(day.date)} · ${formatNumber(day.visits)} visits · ${formatNumber(day.previous)} previously`;
    daySlider.setAttribute('aria-valuetext', description);
    write('[data-day-value]', description);
  };
  daySlider.oninput = inspectDay;
  const total = data.daily.reduce((sum, day) => sum + day.visits, 0);
  const previousTotal = data.daily.reduce((sum, day) => sum + day.previous, 0);
  write('[data-visit-total]', formatNumber(total));
  write(
    '[data-visit-change]',
    changeLabel(percentageChange(total, previousTotal)),
  );
  daySlider.max = String(data.daily.length - 1);
  daySlider.value = daySlider.max;
  inspectDay();
}

function renderChannels(data: PortalSnapshot) {
  const total = data.channels.reduce((sum, channel) => sum + channel.visits, 0);
  const graph = svgElement('svg', {
    viewBox: '0 0 180 180',
    role: 'img',
    'aria-label':
      'Share of website visits by acquisition channel. Exact figures are listed below.',
  });
  graph.append(
    svgElement('circle', { cx: '90', cy: '90', r: '65', class: 'donut-base' }),
  );
  let offset = 0;
  const list = document.querySelector('[data-channels]')!;
  list.replaceChildren();
  for (const channel of data.channels) {
    const percentage = total === 0 ? 0 : (channel.visits / total) * 100;
    const ring = svgElement('circle', {
      cx: '90',
      cy: '90',
      r: '65',
      pathLength: '100',
      stroke: channel.color,
      'stroke-dasharray': `${percentage} ${100 - percentage}`,
      'stroke-dashoffset': String(-offset),
      class: 'donut-segment',
    });
    graph.append(ring);
    offset += percentage;
    const row = element('div', 'portal-channel-row');
    const dot = element('i');
    dot.style.backgroundColor = channel.color;
    const name = element('span');
    name.append(dot, document.createTextNode(channel.name));
    row.append(
      name,
      element(
        'strong',
        '',
        `${formatNumber(channel.visits)} · ${percentage.toFixed(0)}%`,
      ),
    );
    list.append(row);
  }
  const center = svgElement('text', {
    x: '90',
    y: '90',
    'text-anchor': 'middle',
    class: 'donut-number',
  });
  center.textContent = formatNumber(total);
  const label = svgElement('text', {
    x: '90',
    y: '111',
    'text-anchor': 'middle',
    class: 'donut-label',
  });
  label.textContent = 'total visits';
  graph.append(center, label);
  document.querySelector('[data-donut]')!.replaceChildren(graph);
}
function renderTasks() {
  const list = document.querySelector('[data-tasks]')!;
  const labels = {
    active: 'In progress',
    planned: 'Up next',
    complete: 'Completed',
  } as const;
  list.replaceChildren();
  for (const state of ['active', 'planned', 'complete'] as const) {
    if (taskFilter.value !== 'all' && taskFilter.value !== state) continue;
    const group = tasks
      .filter((task) => task.status === state)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const lane = element('section', 'work-lane');
    lane.dataset.state = state;
    const heading = element('h3', 'lane-heading', labels[state]);
    heading.append(element('span', 'lane-count', String(group.length)));
    lane.append(heading);
    const items = element('ul', 'work-items');
    for (const task of group) {
      const item = element('li', 'work-item');
      const due = element(
        'time',
        'work-due',
        `Due ${formatDate(task.dueDate)}`,
      );
      due.dateTime = task.dueDate;
      item.append(
        element('span', 'work-category', task.category),
        element('h4', '', task.title),
        due,
      );
      items.append(item);
    }
    if (group.length) lane.append(items);
    else lane.append(element('p', 'lane-empty', 'No items in this stage.'));
    list.append(lane);
  }
}
taskFilter.addEventListener('change', renderTasks);

function renderWorkspace() {
  if (!workspace) return;
  const { name, website } = workspace;
  write(
    '[data-company-name], [data-heading-company], [data-detail-company], [data-report-company]',
    name,
  );
  write('[data-company-domain]', new URL(website).hostname);
  write('[data-detail-website]', website);
  write(
    '[data-company-initial], [data-avatar]',
    name.slice(0, 1).toUpperCase(),
  );
  const dates = snapshot
    ? `${formatDate(snapshot.periodStart)} – ${formatDate(snapshot.periodEnd)}, ${snapshot.periodEnd.slice(0, 4)}`
    : 'Reporting awaiting its first update';
  write('[data-date-label], [data-report-period]', dates);
  write(
    '[data-detail-updated]',
    snapshot
      ? `${formatDate(snapshot.updatedAt)}, ${snapshot.updatedAt.slice(0, 4)}`
      : 'Awaiting first report',
  );
  write(
    '[data-updated-label]',
    snapshot
      ? `${demo ? 'Illustrative snapshot' : 'Reporting updated'} · ${formatDate(snapshot.updatedAt)}, ${snapshot.updatedAt.slice(0, 4)}`
      : 'Work progress is updated by your Markevance team',
  );
  write(
    '[data-account-type], [data-detail-access]',
    demo ? 'Sample workspace' : 'Client account',
  );
  write(
    '[data-delivery-source]',
    demo ? 'Sample activity' : 'Published updates',
  );
  write(
    '[data-active-count]',
    String(tasks.filter((task) => task.status === 'active').length),
  );
  const scheduled = [...tasks].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  const nextTask =
    scheduled.find((task) => task.status === 'active') ??
    scheduled.find((task) => task.status === 'planned');
  write(
    '[data-next-status]',
    nextTask?.status === 'active'
      ? 'In progress'
      : nextTask
        ? 'Up next'
        : 'Work plan',
  );
  write('[data-next-title]', nextTask?.title ?? 'No upcoming work items');
  write(
    '[data-next-copy]',
    nextTask
      ? `${nextTask.category} · Due ${formatDate(nextTask.dueDate)}, ${nextTask.dueDate.slice(0, 4)}`
      : 'New priorities will appear here when your team publishes them.',
  );
  const table = document.querySelector('[data-daily-rows]')!;
  table.replaceChildren();
  for (const day of (snapshot?.daily ?? []).slice().reverse()) {
    const row = element('tr');
    const change = percentageChange(day.visits, day.previous);
    for (const cell of [
      formatDate(day.date),
      formatNumber(day.visits),
      formatNumber(day.previous),
      change === null
        ? 'No baseline'
        : `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`,
    ])
      row.append(element('td', '', cell));
    table.append(row);
  }
}
// Delivery sections load separately so the website reporting keeps working
// even if they fail or the phase 1-2 tables are not installed yet.
async function refreshDelivery(version = loadVersion) {
  if (!workspace) return;
  let delivery = emptyDelivery(false);
  try {
    delivery = demo ? sampleDelivery() : await loadDelivery(workspace.id);
  } catch {
    delivery = emptyDelivery(false);
  }
  if (version !== loadVersion) return;
  renderDelivery(delivery, {
    clientId: workspace.id,
    demo,
    reload: async () => {
      await refreshDelivery();
      setSection(activeSection);
    },
  });
}
async function load() {
  const version = ++loadVersion;
  main.setAttribute('aria-busy', 'true');
  content.hidden = true;
  status.hidden = false;
  status.textContent = 'Loading your workspace…';
  period.disabled = true;
  try {
    const result = demo
      ? {
          workspace: sampleWorkspace,
          snapshot: sampleSnapshot(Number(period.value)),
          tasks: sampleSnapshot(Number(period.value)).tasks,
          connections: [],
        }
      : await loadClientWorkspace(Number(period.value));
    if (version !== loadVersion) return;
    workspace = result.workspace;
    snapshot = result.snapshot;
    tasks = result.tasks;
    if (snapshot) renderMetrics(snapshot);
    if (snapshot && snapshot.trafficAvailable !== false) {
      renderChart(snapshot);
      renderChannels(snapshot);
    }
    renderTasks();
    renderWorkspace();
    document
      .querySelectorAll<HTMLButtonElement>('[data-export]')
      .forEach((button) => {
        button.disabled = !snapshot || snapshot.trafficAvailable === false;
      });
    write(
      '[data-report-description]',
      snapshot?.trafficAvailable === false
        ? 'Search reporting is available. Website visit exports will be available after Analytics is connected.'
        : 'Export the selected reporting period with daily visits and the previous-period comparison.',
    );
    for (const provider of ['ga4', 'search_console']) {
      const connection = result.connections.find(
        (source) => source.provider === provider,
      );
      const labels: Record<string, string> = {
        pending: 'Awaiting verification',
        syncing: 'Sync in progress',
        connected: 'Connected',
        error: 'Sync needs attention',
      };
      write(
        `[data-source="${provider}"]`,
        connection
          ? (labels[connection.status] ?? 'Awaiting connection')
          : 'Awaiting connection',
      );
    }
    await refreshDelivery(version);
    setSection(activeSection);
    content.hidden = false;
    status.hidden = true;
    period.disabled = false;
  } catch (error) {
    if (version !== loadVersion) return;
    workspace = null;
    snapshot = null;
    status.textContent =
      error instanceof Error
        ? error.message
        : 'Your workspace is temporarily unavailable.';
    status.append(document.createTextNode(' '));
    const link = element('a', '', 'Return to sign in');
    link.href = '/client-portal/';
    status.append(link);
    // The period selector remains usable for an account with a missing period.
    period.disabled = !portalClient;
  } finally {
    if (version === loadVersion) main.setAttribute('aria-busy', 'false');
  }
}
period.addEventListener('change', load);
document.querySelector<HTMLElement>('[data-sample-banner]')!.hidden = !demo;
write('[data-signout] span', demo ? 'Exit sample workspace' : 'Sign out');
document
  .querySelector('[data-signout]')
  ?.addEventListener('click', async () => {
    ++loadVersion;
    content.hidden = true;
    snapshot = null;
    workspace = null;
    if (demo) location.replace('/client-portal/');
    else await signOutPortal();
  });
portalClient?.auth.onAuthStateChange((event) => {
  if (!demo && event === 'SIGNED_OUT') {
    ++loadVersion;
    content.hidden = true;
    snapshot = null;
    workspace = null;
    location.replace('/client-portal/');
  }
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted && !demo) location.reload();
});
for (const button of document.querySelectorAll<HTMLButtonElement>(
  '[data-export]',
)) {
  button.addEventListener('click', () => {
    if (!workspace || !snapshot || snapshot.trafficAvailable === false) return;
    const rows = [
      ['Markevance website report', demo ? 'SAMPLE DATA' : 'Client reporting'],
      ['Business', workspace.name],
      ['Website', workspace.website],
      ['Reporting period', `${snapshot.periodStart} to ${snapshot.periodEnd}`],
      ['Date', 'Visits', 'Previous period visits'],
      ...snapshot.daily.map((day) => [day.date, day.visits, day.previous]),
    ];
    const blob = new Blob(
      [rows.map((row) => row.map(csvCell).join(',')).join('\r\n')],
      { type: 'text/csv;charset=utf-8' },
    );
    const url = URL.createObjectURL(blob);
    const link = element('a');
    link.href = url;
    link.download = `markevance-${demo ? 'sample-' : ''}website-report-${snapshot.periodEnd}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
void load();
if (!demo)
  void isPortalAdmin().then((admin) => {
    document.querySelector<HTMLElement>('[data-admin-link]')!.hidden = !admin;
  });
