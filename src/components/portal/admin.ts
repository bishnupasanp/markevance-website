import {
  isPortalAdmin,
  portalClient,
  signOutPortal,
  readPortalRows as allRows,
} from '../../lib/portal/client.ts';
import { parseSnapshot } from '../../lib/portal/model.ts';

interface Client {
  id: string;
  name: string;
  website: string;
  portal_tasks: { count: number }[];
  portal_memberships: { count: number }[];
}
interface Task {
  id: string;
  client_id: string;
  title: string;
  category: string;
  status: 'planned' | 'active' | 'complete';
  due_date: string;
  updated_at: string;
}
interface Connection {
  provider: string;
  property_id: string;
  status: string;
  last_synced_at: string | null;
  last_error: string | null;
}
interface Member {
  client_id: string;
  user_id: string;
  email: string;
}
interface Invitation {
  email: string;
  status: string;
  message: string | null;
  updated_at: string;
}
interface Report {
  period_days: number;
  updated_at: string;
  snapshot: unknown;
}
const api = portalClient!;
const content = document.querySelector<HTMLElement>('[data-admin-content]')!;
const status = document.querySelector<HTMLElement>('[data-admin-status]')!;
const main = document.querySelector<HTMLElement>('#portal-main')!;
const select = document.querySelector<HTMLSelectElement>('#admin-client')!;
const clientForm =
  document.querySelector<HTMLFormElement>('#admin-client-form')!;
const taskForm = document.querySelector<HTMLFormElement>('#admin-task-form')!;
const sections = {
  clients: [
    'Client workspaces',
    'Manage access, publish progress and keep reporting up to date.',
  ],
  work: [
    'Publish work updates',
    'Publish the priorities, progress and next steps your clients can see.',
  ],
  connections: [
    'Reporting connections',
    'Link approved Google properties and verify each reporting source.',
  ],
  reports: [
    'Client reports',
    'Review reporting periods and publish validated data for this client.',
  ],
  access: [
    'Client access',
    'Invite customers and manage access to the selected workspace.',
  ],
  leads: [
    'Inbound leads',
    'Triage every lead with a recorded reason, and import Formspree submissions.',
  ],
  meetings: [
    'Meetings and briefs',
    'Log each booked meeting with its handoff brief and publish it to the client.',
  ],
  numbers: [
    'Monthly numbers',
    'Enter leads, qualified, booked, attended and opportunities for each month.',
  ],
  monthly: [
    'Reports and files',
    'Write monthly reports and share proposals, contracts and invoices.',
  ],
  approvals: [
    'Approvals',
    'Send ads, landing pages and sequences to the client for sign-off.',
  ],
  requests: [
    'Client requests',
    'Respond to requests and keep their status current.',
  ],
  onboarding: [
    'Onboarding and definitions',
    'Track onboarding steps and publish the agreed ICP and lead definitions.',
  ],
  tools: [
    'Connected tools',
    'Connect Meta Ads, Google Ads, HubSpot and Brevo, and check each sync.',
  ],
  team: [
    'Team and roles',
    'Set client user roles and give strategists and SDRs access to clients.',
  ],
};
let section: keyof typeof sections = 'clients';
let clients: Client[] = [];
let tasks: Task[] = [];
let connections: Connection[] = [];
let reports: Report[] = [];
let editingClient: string | null = null;
let editingTask: Task | null = null;
let selected = new URLSearchParams(location.search).get('client') ?? '';
let busy = false;
let dirty = false;
let generation = 0;
let allowed = false;
let googleReady = false;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  className = '',
): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag);
  result.textContent = text;
  result.className = className;
  return result;
}
function write(selector: string, text: string) {
  document.querySelector<HTMLElement>(selector)!.textContent = text;
}
function notify(message: string, error = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', error);
  if (error) {
    status.tabIndex = -1;
    status.focus();
  }
}
function field(
  form: HTMLFormElement,
  name: string,
): HTMLInputElement | HTMLSelectElement {
  return form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
}
function action(label: string, handler: () => void) {
  const button = element('button', label, 'portal-small-button');
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}
function item(title: string, detail: string) {
  const row = element('div', '', 'admin-item');
  const copy = element('div', '', 'admin-item-copy');
  copy.append(element('strong', title), element('small', detail));
  row.append(copy);
  return row;
}
function dateLabel(value: string) {
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
function updateURL() {
  history.replaceState(
    null,
    '',
    `${location.pathname}${selected ? `?client=${encodeURIComponent(selected)}` : ''}#${section}`,
  );
}
function setSection(next: keyof typeof sections) {
  section = next;
  write('[data-admin-title]', sections[next][0]!);
  write('[data-admin-intro]', sections[next][1]!);
  document
    .querySelectorAll<HTMLElement>('[data-admin-panel]')
    .forEach((panel) => {
      panel.hidden = panel.dataset.adminPanel !== next;
    });
  document
    .querySelectorAll<HTMLElement>('[data-admin-section]')
    .forEach((button) => {
      if (button.dataset.adminSection === next)
        button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  updateURL();
}
function setBusy(value: boolean) {
  busy = value;
  main.setAttribute('aria-busy', String(value));
  content
    .querySelectorAll<HTMLFieldSetElement>('fieldset')
    .forEach((fieldset) => {
      fieldset.disabled =
        value || !allowed || (!selected && fieldset.form !== clientForm);
    });
  content.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
    button.disabled = value;
  });
  select.disabled = value;
  document.querySelector<HTMLButtonElement>('[data-admin-refresh]')!.disabled =
    value;
  document
    .querySelectorAll<HTMLButtonElement>('[data-sync-source]')
    .forEach((button) => {
      button.disabled =
        value ||
        !googleReady ||
        !connections.some(
          (source) => source.provider === button.dataset.syncSource,
        );
    });
}
async function invoke(body: Record<string, unknown>) {
  const { data, error } = await api.functions.invoke('portal-admin', { body });
  if (error) {
    let message =
      'The admin service could not complete this request. Please try again.';
    if (error.context instanceof Response) {
      try {
        const payload = await error.context.json();
        if (typeof payload.error === 'string') message = payload.error;
      } catch {
        /* Keep the safe fallback. */
      }
    }
    throw new Error(message);
  }
  return data;
}
function renderClients() {
  const body = document.querySelector('[data-admin-clients]')!;
  body.replaceChildren();
  select.replaceChildren(element('option', 'Choose a client'));
  (select.firstElementChild as HTMLOptionElement).value = '';
  for (const client of clients) {
    const option = element('option', client.name);
    option.value = client.id;
    select.append(option);
    const row = element('tr');
    row.append(
      element('td', client.name),
      element('td', new URL(client.website).hostname),
      element('td', String(client.portal_tasks[0]?.count ?? 0)),
      element('td', `${client.portal_memberships[0]?.count ?? 0} accounts`),
    );
    const controls = element('td');
    controls.append(
      action('Manage', () => {
        if (!canDiscard()) return;
        selected = client.id;
        void refresh();
      }),
      action('Edit', () => openClient(client)),
    );
    row.append(controls);
    body.append(row);
  }
  select.value = selected;
  document.querySelector<HTMLElement>('[data-no-clients]')!.hidden =
    clients.length > 0;
  for (const selector of ['[data-client-preview]', '[data-report-preview]']) {
    const link = document.querySelector<HTMLAnchorElement>(selector)!;
    link.hidden = !selected;
    link.href = `/client-portal/dashboard/?client=${encodeURIComponent(selected)}`;
  }
}
function resetTask() {
  editingTask = null;
  taskForm.reset();
  dirty = false;
  write('[data-task-editor-title]', 'Add a work item');
  document.querySelector<HTMLElement>('[data-cancel-task]')!.hidden = true;
}
function renderTasks() {
  const list = document.querySelector('[data-admin-tasks]')!;
  list.replaceChildren();
  const filter = document.querySelector<HTMLSelectElement>(
    '[data-admin-task-filter]',
  )!.value;
  const labels = {
    planned: 'Up next',
    active: 'In progress',
    complete: 'Completed',
  };
  const visible = tasks.filter(
    (task) => filter === 'all' || task.status === filter,
  );
  for (const task of visible) {
    const row = item(
      task.title,
      `${task.category} · ${labels[task.status]} · Due ${task.due_date}`,
    );
    row.append(
      action('Edit', () => {
        if (!canDiscard()) return;
        editingTask = task;
        for (const name of ['title', 'category', 'status', 'due_date'] as const)
          field(taskForm, name).value = task[name];
        write('[data-task-editor-title]', 'Edit work item');
        document.querySelector<HTMLElement>('[data-cancel-task]')!.hidden =
          false;
        field(taskForm, 'title').focus();
      }),
      action('Remove', () => {
        if (!confirm(`Remove “${task.title}” from this client’s work plan?`))
          return;
        void run('Removing work item…', async () => {
          const result = await api
            .from('portal_tasks')
            .delete()
            .eq('id', task.id)
            .eq('client_id', selected)
            .eq('updated_at', task.updated_at)
            .select('id');
          if (result.error || !result.data?.length)
            throw new Error(
              'This work item changed. Refresh before trying again.',
            );
          return 'Work item removed.';
        });
      }),
    );
    list.append(row);
  }
  if (!visible.length)
    list.append(
      element(
        'p',
        selected
          ? 'No published work items match this view.'
          : 'Choose a client to manage their work.',
        'portal-muted',
      ),
    );
}
function renderConnections() {
  for (const provider of ['ga4', 'search_console']) {
    const source = connections.find(
      (connection) => connection.provider === provider,
    );
    const form = document.querySelector<HTMLFormElement>(
      `[data-connection-form="${provider}"]`,
    )!;
    field(form, 'property_id').value = source?.property_id ?? '';
    const labels: Record<string, string> = {
      pending: 'Awaiting verification',
      syncing: 'Sync in progress',
      connected: 'Connected',
      error: 'Needs attention',
    };
    write(
      `[data-admin-source-state="${provider}"]`,
      source ? (labels[source.status] ?? 'Awaiting setup') : 'Awaiting setup',
    );
    write(
      `[data-source-detail="${provider}"]`,
      source?.last_error ??
        (source?.last_synced_at
          ? `Last successful sync ${dateLabel(source.last_synced_at)}`
          : source
            ? 'Source saved. Run a sync after Google access is configured.'
            : 'Save your property details to start.'),
    );
  }
}
function renderAccess(members: Member[], invitations: Invitation[]) {
  const list = document.querySelector('[data-admin-members]')!;
  list.replaceChildren();
  for (const member of members) {
    const row = item(member.email, 'Client workspace access');
    row.append(
      action('Remove access', () => {
        if (!confirm(`Remove ${member.email} from this workspace?`)) return;
        void run('Removing workspace access…', async () => {
          const result = await api.rpc('portal_remove_member', {
            p_client_id: selected,
            p_user_id: member.user_id,
          });
          if (result.error)
            throw new Error('Access could not be changed. Try again.');
          return 'Workspace access removed. The account remains available for other assigned clients.';
        });
      }),
    );
    list.append(row);
  }
  if (!members.length)
    list.append(element('p', 'No customer accounts assigned.', 'portal-muted'));
  const activity = document.querySelector('[data-admin-invitations]')!;
  activity.replaceChildren();
  for (const invitation of invitations)
    activity.append(
      item(
        invitation.email,
        `${invitation.status} · ${dateLabel(invitation.updated_at)}${invitation.message ? ` · ${invitation.message}` : ''}`,
      ),
    );
  if (!invitations.length)
    activity.append(
      element(
        'p',
        'No invitations requested from this admin area yet.',
        'portal-muted',
      ),
    );
}
function renderReports(reports: Report[]) {
  const list = document.querySelector('[data-admin-reports]')!;
  list.replaceChildren();
  for (const report of reports) {
    try {
      const snapshot = parseSnapshot(report.snapshot);
      list.append(
        item(
          `${report.period_days}-day report`,
          `${snapshot.periodStart} – ${snapshot.periodEnd} · Updated ${dateLabel(report.updated_at)}`,
        ),
      );
    } catch {
      list.append(
        item(
          `${report.period_days}-day report`,
          'This saved report needs validation before clients can view it.',
        ),
      );
    }
  }
  if (!reports.length)
    list.append(
      element(
        'p',
        'No reports published. Connect a reporting source or import a validated snapshot.',
        'portal-muted',
      ),
    );
}
async function load() {
  const version = ++generation;
  if (!portalClient)
    throw new Error('The portal connection needs configuration.');
  const identity = await api.auth.getUser();
  if (identity.error || !identity.data.user || !(await isPortalAdmin()))
    throw new Error(
      'Sign in with your authorized Markevance admin account to continue.',
    );
  const loadedClients = await allRows<Client>((from, to) =>
    api
      .from('portal_clients')
      .select('id,name,website,portal_tasks(count),portal_memberships(count)')
      .order('name')
      .order('id')
      .range(from, to),
  );
  if (!loadedClients.some((client) => client.id === selected))
    selected = loadedClients[0]?.id ?? '';
  const [loadedTasks, loadedConnections, members, invitations, loadedReports] =
    selected
      ? await Promise.all([
          allRows<Task>((from, to) =>
            api
              .from('portal_tasks')
              .select('id,client_id,title,category,status,due_date,updated_at')
              .eq('client_id', selected)
              .order('due_date')
              .order('id')
              .range(from, to),
          ),
          allRows<Connection>((from, to) =>
            api
              .from('portal_connections')
              .select('provider,property_id,status,last_synced_at,last_error')
              .eq('client_id', selected)
              .order('provider')
              .range(from, to),
          ),
          allRows<Member>((from, to) =>
            api
              .rpc('portal_list_members')
              .eq('client_id', selected)
              .order('user_id')
              .range(from, to),
          ),
          allRows<Invitation>((from, to) =>
            api
              .from('portal_invitations')
              .select('email,status,message,updated_at')
              .eq('client_id', selected)
              .order('updated_at', { ascending: false })
              .order('id')
              .range(from, to),
          ),
          allRows<Report>((from, to) =>
            api
              .from('portal_snapshots')
              .select('period_days,updated_at,snapshot')
              .eq('client_id', selected)
              .order('period_days')
              .range(from, to),
          ),
        ])
      : [[], [], [], [], []];
  if (version !== generation) return;
  allowed = true;
  clients = loadedClients;
  tasks = loadedTasks;
  connections = loadedConnections;
  reports = loadedReports;
  write('[data-admin-email]', identity.data.user.email ?? 'Administrator');
  renderClients();
  renderTasks();
  renderConnections();
  renderAccess(members, invitations);
  renderReports(reports);
  resetTask();
  document.querySelector<HTMLFormElement>('#admin-report-form')!.reset();
  document.querySelector<HTMLFormElement>('#admin-invite-form')!.reset();
  document.querySelector<HTMLElement>('[data-client-editor]')!.hidden = true;
  document.querySelector<HTMLElement>('[data-admin-login]')!.hidden = true;
  document.querySelector<HTMLElement>('[data-admin-refresh]')!.hidden = false;
  content.hidden = false;
  updateURL();
  document.dispatchEvent(
    new CustomEvent('portal-admin:loaded', { detail: { clientId: selected } }),
  );
  await refreshGoogleStatus();
}
async function refresh() {
  if (busy) return;
  setBusy(true);
  notify('Loading administration…');
  try {
    await load();
    notify('');
  } catch (error) {
    deny(error);
  } finally {
    setBusy(false);
  }
}
function deny(error: unknown) {
  allowed = false;
  content.hidden = true;
  googleReady = false;
  clients = [];
  tasks = [];
  connections = [];
  notify(
    error instanceof Error
      ? error.message
      : 'Administration is temporarily unavailable.',
    true,
  );
  document.querySelector<HTMLElement>('[data-admin-login]')!.hidden = false;
}
async function run(message: string, operation: () => Promise<string>) {
  if (busy || !allowed) return;
  setBusy(true);
  notify(message);
  try {
    const result = await operation();
    await load();
    dirty = false;
    notify(result);
  } catch (error) {
    notify(
      error instanceof Error ? error.message : 'The change could not be saved.',
      true,
    );
  } finally {
    setBusy(false);
  }
}
function canDiscard() {
  if (dirty && !confirm('Discard your unsaved changes?')) return false;
  dirty = false;
  return true;
}
function openClient(client?: Client) {
  if (!canDiscard()) return;
  editingClient = client?.id ?? null;
  clientForm.reset();
  field(clientForm, 'name').value = client?.name ?? '';
  field(clientForm, 'website').value = client?.website ?? '';
  write('[data-client-editor-title]', client ? 'Edit client' : 'Add client');
  setSection('clients');
  document.querySelector<HTMLElement>('[data-client-editor]')!.hidden = false;
  field(clientForm, 'name').focus();
}
document
  .querySelectorAll<HTMLButtonElement>('[data-admin-section]')
  .forEach((button) =>
    button.addEventListener('click', () => {
      if (!canDiscard()) return;
      resetTask();
      renderConnections();
      document.querySelector<HTMLElement>('[data-client-editor]')!.hidden =
        true;
      document.querySelector<HTMLFormElement>('#admin-report-form')!.reset();
      document.querySelector<HTMLFormElement>('#admin-invite-form')!.reset();
      setSection(button.dataset.adminSection as keyof typeof sections);
    }),
  );
select.addEventListener('change', () => {
  if (!canDiscard()) {
    select.value = selected;
    return;
  }
  selected = select.value;
  void refresh();
});
document
  .querySelector('[data-admin-refresh]')!
  .addEventListener('click', () => {
    if (canDiscard()) void refresh();
  });
document
  .querySelector('[data-new-client]')!
  .addEventListener('click', () => openClient());
document
  .querySelector('[data-cancel-client]')!
  .addEventListener('click', () => {
    if (canDiscard())
      document.querySelector<HTMLElement>('[data-client-editor]')!.hidden =
        true;
  });
document.querySelector('[data-cancel-task]')!.addEventListener('click', () => {
  if (canDiscard()) resetTask();
});
document
  .querySelector('[data-admin-task-filter]')!
  .addEventListener('change', renderTasks);
document
  .querySelector('[data-admin-signout]')!
  .addEventListener('click', () => {
    if (canDiscard()) void signOutPortal();
  });
content.addEventListener('input', (event) => {
  if (event.target instanceof Element && event.target.closest('form'))
    dirty = true;
});
window.addEventListener('beforeunload', (event) => {
  if (dirty) event.preventDefault();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});
portalClient?.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') {
    ++generation;
    allowed = false;
    content.hidden = true;
    location.replace('/client-portal/');
  }
});

clientForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!clientForm.reportValidity()) return;
  void run('Saving client…', async () => {
    const website = new URL(field(clientForm, 'website').value.trim());
    if (
      website.protocol !== 'https:' ||
      website.username ||
      website.password ||
      website.pathname !== '/' ||
      website.search ||
      website.hash
    )
      throw new Error(
        'Use the HTTPS website origin, such as https://example.com.',
      );
    const values = {
      name: field(clientForm, 'name').value.trim(),
      website: website.origin,
    };
    const original = clients.find((client) => client.id === editingClient);
    const result = original
      ? await api
          .from('portal_clients')
          .update(values)
          .eq('id', original.id)
          .eq('name', original.name)
          .eq('website', original.website)
          .select('id')
          .single()
      : await api.from('portal_clients').insert(values).select('id').single();
    if (result.error)
      throw new Error(
        'Client could not be saved. Check the details and try again.',
      );
    selected = result.data.id;
    return 'Client workspace saved.';
  });
});
taskForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!taskForm.reportValidity() || !selected) return;
  void run('Publishing work item…', async () => {
    const values = {
      client_id: selected,
      title: field(taskForm, 'title').value.trim(),
      category: field(taskForm, 'category').value.trim(),
      status: field(taskForm, 'status').value,
      due_date: field(taskForm, 'due_date').value,
    };
    const result = editingTask
      ? await api
          .from('portal_tasks')
          .update(values)
          .eq('id', editingTask.id)
          .eq('client_id', selected)
          .eq('updated_at', editingTask.updated_at)
          .select('id')
      : await api.from('portal_tasks').insert(values).select('id');
    if (result.error || !result.data?.length)
      throw new Error(
        'The task changed or could not be saved. Refresh and check its current status.',
      );
    return 'Work item published to the client dashboard.';
  });
});
document
  .querySelector<HTMLFormElement>('#admin-invite-form')!
  .addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!form.reportValidity() || !selected) return;
    void run('Preparing customer access…', async () => {
      const result = await invoke({
        action: 'invite',
        clientId: selected,
        email: field(form, 'email').value.trim(),
      });
      form.reset();
      return result.message;
    });
  });
document
  .querySelectorAll<HTMLFormElement>('[data-connection-form]')
  .forEach((form) =>
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!form.reportValidity() || !selected) return;
      void run('Saving reporting source…', async () => {
        const result = await api.rpc('portal_save_connection', {
          p_client_id: selected,
          p_provider: form.dataset.connectionForm,
          p_property_id: field(form, 'property_id').value.trim(),
        });
        if (result.error)
          throw new Error(
            'Source could not be saved. Use a numeric GA4 property ID or the exact Search Console property address.',
          );
        return 'Reporting source saved. Run a sync to verify access.';
      });
    }),
  );
document
  .querySelectorAll<HTMLButtonElement>('[data-sync-source]')
  .forEach((button) =>
    button.addEventListener('click', () => {
      if (dirty && !canDiscard()) return;
      void run('Syncing Google reporting…', async () => {
        const result = await invoke({
          action: 'sync',
          clientId: selected,
          provider: button.dataset.syncSource,
        });
        const sync = result.results?.[0];
        if (!sync?.success) {
          await load();
          throw new Error(sync?.message ?? 'Sync could not be completed.');
        }
        return sync.message;
      });
    }),
  );
document
  .querySelector<HTMLFormElement>('#admin-report-form')!
  .addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    if (!form.reportValidity() || !selected) return;
    void run('Validating reporting snapshot…', async () => {
      const file = (field(form, 'report') as HTMLInputElement).files?.[0];
      if (!file || file.size > 200000)
        throw new Error('Choose a reporting JSON file smaller than 200 KB.');
      let report;
      try {
        report = parseSnapshot(JSON.parse(await file.text()));
      } catch {
        throw new Error(
          'The file does not match the reporting format. Check dates, measures and daily records.',
        );
      }
      const previous = reports.find(
        (saved) => saved.period_days === report.periodDays,
      );
      const result = await api.rpc('portal_import_report', {
        p_client_id: selected,
        p_snapshot: report,
        p_expected_updated_at: previous?.updated_at ?? null,
      });
      if (result.error)
        throw new Error(
          'The report changed or could not be published. Refresh and review the current reporting period.',
        );
      form.reset();
      return `${report.periodDays}-day report published.`;
    });
  });

const initial = location.hash.slice(1);
if (Object.hasOwn(sections, initial))
  section = initial as keyof typeof sections;
setSection(section);
async function refreshGoogleStatus() {
  const version = generation;
  try {
    const result = await invoke({ action: 'status' });
    if (version !== generation || !allowed) return;
    googleReady = result.googleReady === true;
    write(
      '[data-google-status]',
      googleReady
        ? `Secure reporting credential configured. Grant property access to ${result.serviceEmail} before syncing.`
        : 'Google reporting still needs its initial setup. Your property details can be saved while secure credentials are configured.',
    );
  } catch {
    googleReady = false;
    write(
      '[data-google-status]',
      'The reporting service could not be reached. Refresh to check its connection.',
    );
  }
}
void refresh();
