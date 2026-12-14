'use strict';
/* xMender single-page UI. No build step, no framework. All DOM is built with
   h(), which sets text via textContent, so server data is never parsed as HTML. */

// ── Helpers ──────────────────────────────────────────────────────────────────

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function icon(paths) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    s.append(p);
  }
  return s;
}
const ICONS = {
  dashboard: ['M3 13h8V3H3z', 'M13 21h8V11h-8z', 'M3 21h8v-6H3z', 'M13 9h8V3h-8z'],
  inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z'],
  tag: ['M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z', 'M7 7h.01'],
  people: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M23 21v-2a4 4 0 0 0-3-3.9', 'M16 3.1a4 4 0 0 1 0 7.8'],
  info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 16v-4', 'M12 8h.01'],
  forums: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  chat: ['M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5z', 'M8 11h.01', 'M12 11h.01', 'M16 11h.01'],
  tasks: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6l1 1 2-2', 'M4 12l1 1 2-2', 'M4 18l1 1 2-2'],
  integrations: ['M8 12h8', 'M6 8a4 4 0 0 0 0 8h2', 'M18 8a4 4 0 0 1 0 8h-2'],
  settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.8-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15.4H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 4.6V4.5a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.8h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'],
  usage: ['M3 3v18h18', 'M7 16v-4', 'M12 16V8', 'M17 16v-7'],
  admin: ['M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z', 'M9 12l2 2 4-4'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  refresh: ['M21 12a9 9 0 1 1-2.6-6.4', 'M21 3v6h-6'],
  chevron: ['M6 9l6 6 6-6'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  docs: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z', 'M9 7h7', 'M9 11h5'],
  wand: ['M15 4V2', 'M15 16v-2', 'M8 9h2', 'M20 9h2', 'M17.8 11.8L19 13', 'M15 9h.01', 'M17.8 6.2L19 5', 'M3 21l9-9', 'M12.2 6.2L11 5'],
  external: ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6', 'M10 14L21 3'],
};

/* Eye button that calls show(true) while held (mouse, touch or Space/Enter) and
   show(false) on release. Integrations page only; other pages never reveal. */
function holdToReveal(show, label) {
  const btn = h('button', { type: 'button', class: 'reveal', title: `Hold to show ${label}`, 'aria-label': `Hold to show ${label}` }, icon(ICONS.eye));
  const on = (e) => { if (e.button !== undefined && e.button !== 0) return; e.preventDefault();
    // Capture: release ends the hold wherever the pointer is. No pointerleave, since
    // revealed text can resize and move the button out from under a held cursor.
    if (e.pointerId !== undefined) { try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ } }
    btn.classList.add('active'); show(true); };
  const off = () => { if (!btn.classList.contains('active')) return; btn.classList.remove('active'); show(false); };
  btn.addEventListener('pointerdown', on);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) btn.addEventListener(ev, off);
  btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) on(e); });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') off(); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  return btn;
}

// Masked text with a hold-to-reveal eye button.
function revealText(masked, full, label) {
  const text = h('span', { class: 'masked' }, masked);
  return h('span', { class: 'reveal-wrap' }, text, holdToReveal((v) => { text.textContent = v ? full : masked; }, label));
}

async function api(method, path, body) {
  const opts = { method, headers: { 'x-xmender': '1' }, credentials: 'same-origin' };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, opts);
  } catch (e) {
    throw new Error('Cannot reach xMender. Is the service running?');
  }
  let data = null;
  try { data = await res.json(); } catch (_) { /* empty body */ }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/')) { boot(); }
    let msg = data && data.detail;
    let extra = null;
    if (Array.isArray(msg)) msg = msg.map((d) => d.msg).join('; ');
    else if (msg && typeof msg === 'object') { extra = msg; msg = msg.message; }
    const err = new Error(msg || `Request failed (${res.status}).`);
    err.status = res.status;
    err.data = extra;
    throw err;
  }
  return data;
}

function toast(msg, kind) {
  const t = h('div', { class: `toast ${kind || ''}` }, msg);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), kind === 'err' ? 7000 : 4000);
}

async function withBusy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.replaceChildren(h('span', { class: 'spin' }), ' ' + label);
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = label; }
}

function fmtTime(iso) {
  if (!iso) return 'never';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return d.toLocaleString();
}

// Costs arrive as integer nano-dollars. Under $1 show up to 6 decimals.
function fmtUsd(nanos) {
  if (nanos === null || nanos === undefined) return '—';
  const usd = nanos / 1e9;
  if (usd >= 1) return '$' + usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (nanos > 0 && usd < 0.0000005) return '< $0.000001';
  return '$' + usd.toFixed(nanos === 0 ? 2 : 6);
}
function fmtRate(s) { return '$' + Number(s).toFixed(Math.max(2, (String(s).split('.')[1] || '').length)); }
function exactUsd(nanos) { return nanos === null || nanos === undefined ? 'price unknown' : '$' + (nanos / 1e9).toFixed(9) + ' exact'; }
function fmtNum(n) { return (n || 0).toLocaleString('en-US'); }

function field(label, input, hint) {
  return h('div', { class: 'field' }, h('label', {}, label), input, hint ? h('div', { class: 'hint' }, hint) : null);
}

function switchEl(checked, onchange, label) {
  const input = h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked, e.target) });
  return h('label', { class: 'switch' }, input, h('span', { class: 'track' }), label ? h('span', {}, label) : null);
}

function modal(title, lead, body, actions) {
  const close = () => back.remove();
  const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
    h('h3', {}, title),
    lead ? h('p', { class: 'lead' }, lead) : null,
    body,
    h('div', { class: 'btn-row end foot' }, actions(close)));
  const back = h('div', { class: 'modal-backdrop', onmousedown: (e) => { if (e.target === back) close(); } }, box);
  document.addEventListener('keydown', function esc(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); }
  });
  document.body.append(back);
  const first = box.querySelector('input, select, textarea');
  if (first) first.focus();
  return close;
}

// ── Docs ────────────────────────────────────────────────────────────────────
/* The docs content lives in /static/docs/*.md and is rendered by docs.js
   (XDocs), which the standalone /docs page uses too. `addr` is "section" or
   "section/heading-id", as in /docs#addr. */
function openDocs(addr) {
  const ext = h('a', { class: 'btn small', href: '/docs' + (addr ? '#' + addr : ''), target: '_blank', rel: 'noopener', title: 'Open the docs in a new tab' },
    'New tab', icon(ICONS.external));
  const body = h('div', { class: 'docs-modal-body' });
  const box = h('div', { class: 'modal docs-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Documentation' },
    h('div', { class: 'docs-modal-head' }, h('h3', {}, 'Docs'), ext,
      h('button', { class: 'ghost small', title: 'Close', 'aria-label': 'Close docs', onclick: () => close() }, '✕')),
    body);
  const back = h('div', { class: 'modal-backdrop docs-backdrop', onmousedown: (e) => { if (e.target === back) close(); } }, box);
  const esc = (e) => { if (e.key === 'Escape') close(); };
  function close() { back.remove(); document.removeEventListener('keydown', esc); }
  document.addEventListener('keydown', esc);
  document.body.append(back);
  XDocs.mount(body, { start: addr, focusSearch: !addr, onChange: (a) => { ext.href = '/docs#' + a; } });
}

// A link that opens the docs modal on a plain click (ctrl/middle click: new tab).
function docsLink(addr, ...label) {
  return h('a', { href: '/docs#' + addr, onclick: (e) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    openDocs(addr);
  } }, ...label);
}

function confirmDialog(title, text, okLabel, danger) {
  return new Promise((resolve) => {
    modal(title, null, h('p', { class: 'small' }, text), (close) => [
      h('button', { onclick: () => { close(); resolve(false); } }, 'Cancel'),
      h('button', { class: danger ? 'danger' : 'primary', onclick: () => { close(); resolve(true); } }, okLabel),
    ]);
  });
}

// ── State & routing ─────────────────────────────────────────────────────────

const S = { me: null, auth: null };
const app = () => document.getElementById('app');

async function boot() {
  try {
    S.auth = await api('GET', '/api/auth/state');
  } catch (e) {
    app().replaceChildren(authCard('Unavailable', h('p', { class: 'error-box' }, e.message)));
    return;
  }
  S.me = S.auth.user;
  if (S.auth.setup_required) return renderSetup();
  if (!S.me) return location.hash === '#/register' && S.auth.registration_enabled ? renderRegister() : renderLogin();
  route();
}

window.addEventListener('hashchange', () => { if (S.me) route(); else boot(); });

const ROUTES = [
  { path: 'dashboard', label: 'Dashboard', icon: 'dashboard', view: viewDashboard },
  { path: 'inbox', label: 'Inbox', icon: 'inbox', view: viewInbox },
  { path: 'sessions', label: 'Sessions', icon: 'chat', view: viewSessions },
  { path: 'tasks', label: 'Tasks', icon: 'tasks', view: viewTasks, perm: 'tasks' },
  { path: 'integrations', label: 'Integrations', icon: 'integrations', view: viewIntegrations, perm: 'integrations' },
  { path: 'usage', label: 'Usage', icon: 'usage', view: viewUsage },
  { path: 'settings', label: 'Settings', icon: 'settings', view: viewSettings },
  { path: 'admin', label: 'Admin', icon: 'admin', view: viewAdmin, admin: true },
];

function can(perm) { return S.me && (S.me.is_admin || S.me.permissions.includes(perm)); }
function allowed(r) { return (!r.perm || can(r.perm)) && (!r.admin || S.me.is_admin); }

function browserZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (_) { return 'UTC'; }
}
function allZones() {
  try { return Intl.supportedValuesOf('timeZone'); } catch (_) { return [browserZone(), 'UTC']; }
}
function zoneSelect(value, emptyLabel) {
  const zones = allZones();
  const sel = h('select', {}, emptyLabel ? h('option', { value: '' }, emptyLabel) : null,
    (value && !zones.includes(value) ? [value, ...zones] : zones).map((z) => h('option', { value: z }, z)));
  sel.value = value || '';
  return sel;
}

// The first time a user is signed in, store their browser's time zone.
let tzSaved = false;
function ensureTimezone() {
  if (tzSaved || !S.me || S.me.timezone) return;
  tzSaved = true;
  api('PUT', '/api/me/settings', { timezone: browserZone() }).then((r) => { S.me = r.user; }).catch(() => {});
}

function route() {
  ensureTimezone();
  const [name, ...rest] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  const r = ROUTES.find((x) => x.path === name && allowed(x)) || ROUTES[0];
  if (r.path !== name) { history.replaceState(null, '', '#/' + r.path); }
  const main = h('main', { class: 'main' });
  app().replaceChildren(h('div', { class: 'shell' }, sidebar(r.path), main));
  r.view(main, rest);
}

function sidebar(active) {
  return h('nav', { class: 'sidebar', 'aria-label': 'Sidebar' },
    h('div', { class: 'sidebar-brand' }, h('span', { class: 'wordmark' }, 'xMender'), h('small', {}, 'everyday automation')),
    h('div', { class: 'nav' }, ROUTES.filter(allowed).map((r) =>
      h('a', { href: '#/' + r.path, class: r.path === active ? 'active' : '' }, icon(ICONS[r.icon]), h('span', {}, r.label))),
    h('div', { class: 'nav-sep', role: 'separator' }),
    h('div', { class: 'nav-docs' },
      h('a', { href: '/docs', class: 'docs-open', title: 'Open the docs here', onclick: (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        openDocs();
      } }, icon(ICONS.docs), h('span', {}, 'Docs')),
      h('a', { href: '/docs', class: 'docs-ext', target: '_blank', rel: 'noopener', title: 'Open the docs in a new tab', 'aria-label': 'Open the docs in a new tab' }, icon(ICONS.external)))),
    h('div', { class: 'user-bar' },
      h('div', { class: 'avatar' }, S.me.username.slice(0, 2)),
      h('div', { class: 'who' }, S.me.username, h('small', {}, S.me.is_root ? 'owner' : S.me.is_admin ? 'admin' : 'user')),
      h('button', { class: 'ghost small', title: 'Log out', 'aria-label': 'Log out', onclick: logout }, icon(ICONS.logout))));
}

async function logout() {
  try { await api('POST', '/api/auth/logout'); } catch (_) { /* ignore */ }
  S.me = null;
  history.replaceState(null, '', '#/');
  boot();
}

function page(main, title, sub, actions, ...content) {
  main.replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, title), sub ? h('p', {}, sub) : null),
      actions ? h('div', { class: 'btn-row' }, actions) : null),
    ...content, XBuild.footer()));
}

// ── Auth screens ────────────────────────────────────────────────────────────

function authCard(note, ...content) {
  return h('div', { class: 'auth-wrap' }, h('div', { class: 'auth-card' },
    h('div', { class: 'logo' }, h('span', { class: 'wordmark' }, 'xMender')),
    note ? h('p', { class: 'note' }, note) : null, ...content), XBuild.footer());
}

function authForm(fields, submitLabel, onsubmit, footer) {
  const err = h('p', { class: 'error-box hidden' });
  const btn = h('button', { class: 'primary block', type: 'submit' }, submitLabel);
  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      err.classList.add('hidden');
      try { await withBusy(btn, () => onsubmit(form)); } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
    },
  }, err, fields, btn, footer || null);
  return form;
}

function renderSetup() {
  const temp = h('input', { type: 'password', name: 'temp', autocomplete: 'off', required: true });
  const pw = h('input', { type: 'password', name: 'pw', autocomplete: 'new-password', required: true, minlength: 10 });
  const pw2 = h('input', { type: 'password', name: 'pw2', autocomplete: 'new-password', required: true });
  app().replaceChildren(authCard('First-time setup of the admin account',
    h('div', { class: 'callout aqua' }, 'A temporary password was printed to the xMender service output (stdout). With systemd: ',
      h('code', {}, 'journalctl -u xmender'), '. Paste it below and choose a new password.'),
    authForm([
      field('Username', h('input', { type: 'text', value: 'admin', disabled: true, autocomplete: 'username' })),
      field('Temporary password', temp),
      field('New password', pw, 'At least 10 characters.'),
      field('Repeat new password', pw2),
    ], 'Finish setup', async () => {
      if (pw.value !== pw2.value) throw new Error('Passwords do not match.');
      const r = await api('POST', '/api/auth/setup', { temp_password: temp.value, new_password: pw.value });
      S.me = r.user;
      toast('Admin account ready.', 'ok');
      location.hash = '#/integrations';
      boot();
    })));
}

function renderLogin() {
  const user = h('input', { type: 'text', autocomplete: 'username', required: true });
  const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  app().replaceChildren(authCard(null, authForm([field('Username', user), field('Password', pw)], 'Log in', async () => {
    const r = await api('POST', '/api/auth/login', { username: user.value, password: pw.value });
    S.me = r.user;
    boot();
  }, S.auth.registration_enabled ? h('p', { class: 'alt' }, 'No account? ', h('a', { href: '#/register' }, 'Create one')) : null)));
}

function renderRegister() {
  const user = h('input', { type: 'text', autocomplete: 'username', required: true });
  const pw = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 10 });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', required: true });
  app().replaceChildren(authCard('Create an account', authForm([
    field('Username', user, '3-32 characters: letters, digits, _ . -'),
    field('Password', pw, 'At least 10 characters.'),
    field('Repeat password', pw2),
  ], 'Create account', async () => {
    if (pw.value !== pw2.value) throw new Error('Passwords do not match.');
    const r = await api('POST', '/api/auth/register', { username: user.value, password: pw.value });
    S.me = r.user;
    location.hash = '#/dashboard';
    boot();
  }, h('p', { class: 'alt' }, h('a', { href: '#/' }, 'Back to log in')))));
}

// ── Dashboard ───────────────────────────────────────────────────────────────

const STATUS_CHIP = { completed: 'lime', partial: 'pink', stopped: '', skipped: '', error: 'red' };
const OUTCOME_CHIP = { pass: 'aqua', 'no-match': 'pink', stop: '', skip: '', sent: 'lime', error: 'red' };

// The open Dashboard and Inbox reload their lists in place every DASH_REFRESH_SEC. This
// only re-reads what the server already has; checking mail stays the poller's job.
const DASH_REFRESH_SEC = 30;
const NEW_SEEN_AFTER_MS = 12000; // page focused this long counts as "seen"...
const NEW_LINGER_MS = 5000;      // ...and the "new" marks stay this much longer.

async function viewDashboard(main) {
  const inboxes = h('div', { class: 'grid-cards' });
  const posts = h('div', { class: 'posts' });
  const moreBtn = h('button', { class: 'secondary hidden', onclick: () => withBusy(moreBtn, loadOlder) }, 'Show older posts');
  page(main, 'Dashboard', 'Your connected inboxes, and what your tasks posted here. Mail and run logs are under Inbox.', null,
    h('h2', {}, h('span', { class: 'dot' }), 'Inboxes'), inboxes,
    h('h2', {}, h('span', { class: 'dot pink' }), 'Posts',
      h('button', { type: 'button', class: 'ghost small', title: 'What are posts?', 'aria-label': 'Help: posts', onclick: () => openDocs('activity/posts') }, '?')),
    posts, h('div', { class: 'posts-more' }, moreBtn));

  const inboxCards = new Map(); // inbox id -> { el, sig }
  const postCards = new Map();  // post id -> card
  let failed = 0, oldest = null;

  async function load() {
    try {
      const [st, ps] = await Promise.all([api('GET', '/api/status'), api('GET', '/api/posts?limit=20')]);
      if (!main.isConnected) return;
      renderInboxes(st);
      renderPosts(ps, false);
      failed = 0;
    } catch (e) {
      if (failed++ === 0) toast(e.message, 'err');
    }
  }

  async function loadOlder() {
    try {
      renderPosts(await api('GET', `/api/posts?limit=20&before_id=${oldest}`), true);
    } catch (e) { toast(e.message, 'err'); }
  }

  // Newest first. A reload only adds posts newer than the ones shown (and the
  // first page on the first load); "Show older posts" appends the next page.
  function renderPosts(ps, older) {
    const first = !postCards.size && oldest === null;
    for (const p of older ? ps.posts : [...ps.posts].reverse()) {
      if (postCards.has(p.id)) continue;
      const el = postCard(p, () => { postCards.delete(p.id); syncEmpty(); });
      postCards.set(p.id, el);
      if (older) posts.append(el); else posts.prepend(el);
      if (!first && !older) el.classList.add('is-new');
    }
    if (ps.posts.length && (older || first)) oldest = Math.min(oldest ?? Infinity, ...ps.posts.map((p) => p.id));
    if (older || first) moreBtn.classList.toggle('hidden', !ps.more);
    syncEmpty();
  }

  function syncEmpty() {
    if (postCards.size) { posts.querySelector(':scope > .empty')?.remove(); return; }
    if (posts.querySelector(':scope > .empty')) return;
    posts.replaceChildren(h('div', { class: 'empty' }, 'Nothing posted yet. Add a ',
      docsLink('steps/dashboard_post', 'Template post (Dashboard)'), ' or ', docsLink('steps/dashboard_agent', 'Dashboard (Agent)'),
      ' step to a task and what it writes shows up here.'));
  }

  function renderInboxes(st) {
    if (!st.inboxes.length) {
      inboxCards.clear();
      if (!inboxes.querySelector(':scope > .empty')) inboxes.replaceChildren(h('div', { class: 'empty' }, 'No Gmail inbox connected yet. ',
        can('integrations') ? h('a', { href: '#/integrations' }, 'Connect one') : 'Ask an admin for access.'));
      return;
    }
    inboxes.querySelector(':scope > .empty')?.remove();
    const ids = new Set(st.inboxes.map((i) => i.id));
    for (const [id, c] of inboxCards) if (!ids.has(id)) { c.el.remove(); inboxCards.delete(id); }
    let prev = null;
    for (const i of st.inboxes) {
      const sig = JSON.stringify([i, st.poll_interval_minutes]);
      let c = inboxCards.get(i.id);
      if (!c) {
        c = { el: inboxCard(i, st.poll_interval_minutes), sig };
        if (prev) prev.after(c.el); else inboxes.prepend(c.el);
        inboxCards.set(i.id, c);
      } else if (c.sig !== sig && !hasSelection(c.el)) {
        const el = inboxCard(i, st.poll_interval_minutes);
        c.el.replaceWith(el);
        c = { el, sig };
        inboxCards.set(i.id, c);
      }
      prev = c.el;
    }
  }

  // Reload the cards every DASH_REFRESH_SEC; keep "checked …" ticking in between.
  let ticks = 0;
  const timer = setInterval(() => {
    if (!main.isConnected) { clearInterval(timer); return; }
    if (++ticks % DASH_REFRESH_SEC === 0) load();
    for (const el of main.querySelectorAll('[data-ts]')) {
      const t = (el.dataset.pre || '') + fmtTime(el.dataset.ts || null);
      if (el.textContent !== t) el.textContent = t;
    }
  }, 1000);
  await load();
}

// One dashboard post: the email it is about (links into the Inbox), the task
// that posted it, then its markdown text.
function postCard(p, onRemoved) {
  const e = p.email;
  const mailHref = `#/inbox/${e.category || 'primary'}/${e.id}`;
  const del = h('button', { type: 'button', class: 'ghost small', title: 'Remove this post', 'aria-label': 'Remove this post',
    onclick: async () => {
      if (!await confirmDialog('Remove post?', 'The post is removed from the Dashboard. The email and its run log stay in the Inbox.', 'Remove', true)) return;
      try {
        await api('DELETE', `/api/posts/${p.id}`);
        card.remove();
        onRemoved();
      } catch (err) { toast(err.message, 'err'); }
    } }, '✕');
  const task = p.task_id && can('tasks')
    ? h('a', { href: `#/tasks/${p.task_id}`, class: 'chip pink', title: 'Open the task that posted this' }, p.task_name)
    : h('span', { class: 'chip pink', title: p.task_id ? 'The task that posted this' : 'This task was deleted' }, p.task_name);
  const card = h('article', { class: 'card post accent-pink', dataset: { id: p.id } },
    h('div', { class: 'card-head' },
      h('a', { href: mailHref, class: 'card-title post-mail', title: 'Open this email in the Inbox' }, icon(ICONS.inbox), e.subject || '(no subject)'),
      h('div', { class: 'mail-meta' }, h('span', { class: 'card-sub', dataset: { ts: p.created_at || '' } }, fmtTime(p.created_at)), del)),
    h('div', { class: 'post-from' }, h('span', { class: 'card-sub' }, e.sender), task),
    p.title ? h('div', { class: 'post-title' }, p.title) : null,
    XMd.render(p.body));
  return card;
}

// ── Inbox ───────────────────────────────────────────────────────────────────

// Gmail's inbox tabs, in Gmail's order. Mail with no known tab is Primary.
const INBOX_TABS = [
  { id: 'primary', label: 'Primary', icon: 'inbox' },
  { id: 'promotions', label: 'Promotions', icon: 'tag' },
  { id: 'social', label: 'Social', icon: 'people' },
  { id: 'updates', label: 'Updates', icon: 'info' },
  { id: 'forums', label: 'Forums', icon: 'forums' },
];

function inboxTabs(active) {
  return h('div', { class: 'inbox-tabs', role: 'tablist', 'aria-label': 'Inbox category' }, INBOX_TABS.map((t) =>
    h('a', { href: t.id === 'primary' ? '#/inbox' : `#/inbox/${t.id}`, role: 'tab', class: `inbox-tab tab-${t.id}${t.id === active ? ' active' : ''}`,
      'aria-selected': String(t.id === active), title: t.label }, icon(ICONS[t.icon]), h('span', {}, t.label))));
}

async function viewInbox(main, rest) {
  const cat = INBOX_TABS.some((t) => t.id === rest[0]) ? rest[0] : 'primary';
  // #/inbox/<tab>/<email id> (links from Dashboard posts): open that email.
  const target = /^\d+$/.test(rest[1] || '') ? Number(rest[1]) : null;
  const pinned = h('div', { class: 'pinned' });
  const refreshBtn = h('button', { class: 'secondary', onclick: () => withBusy(refreshBtn, refresh) }, icon(ICONS.refresh), 'Refresh now');
  const live = h('span', { class: 'live-note', title: 'This page reloads its lists on its own. It does not check mail; Refresh now does.' });
  const feed = h('div', { class: 'feed' });
  const divider = h('div', { class: 'new-divider', role: 'separator' }, 'new above');
  main.classList.add('live'); // we keep the scroll position ourselves (keepScroll)
  page(main, 'Inbox', 'New mail is checked automatically; refresh to check right away.', [live, refreshBtn],
    inboxTabs(cat), pinned, feed);

  const cards = new Map();      // email id -> { el, sig }
  const fresh = new Set();      // email ids marked new
  const baseTitle = document.title.replace(/^\(\d+\) /, '');
  let first = true, loading = null, nextAt = 0, failed = 0, lastArrival = 0, focusSince = null;

  function load() {
    if (!loading) loading = (async () => {
      try {
        const em = await api('GET', `/api/emails?limit=50&category=${cat}`);
        if (!main.isConnected) return;
        keepScroll(() => renderFeed(em.emails));
        first = false;
        failed = 0;
      } catch (e) {
        if (failed++ === 0) toast(e.message, 'err');
      } finally {
        loading = null;
        nextAt = Date.now() + DASH_REFRESH_SEC * 1000;
        tick();
      }
    })();
    return loading;
  }

  async function refresh() {
    let r;
    try { r = await api('POST', '/api/poll'); } catch (e) { toast(e.message, 'err'); return; }
    const n = r.results.reduce((a, x) => a + (x.new || 0), 0);
    const errs = r.results.filter((x) => x.error);
    if (errs.length) toast(errs.map((e) => e.error).join(' · '), 'err');
    else toast(n ? `${n} new email${n > 1 ? 's' : ''} processed.` : 'No new mail.', 'ok');
    await loading; // a reload already running started before the check
    await load();
  }

  // Content added or resized above the viewport must not move what the user is
  // looking at: remember the first mail card that starts in view (else the one
  // cut by the top edge) and scroll it back to the same spot.
  function keepScroll(fn) {
    const top = main.getBoundingClientRect().top;
    let anchor = null;
    if (feed.getBoundingClientRect().top < top) {
      for (const el of feed.children) {
        if (!el.classList.contains('mail')) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom <= top) continue;
        anchor = { id: Number(el.dataset.id), y: r.top };
        if (r.top >= top) break;
      }
    }
    fn();
    const c = anchor && cards.get(anchor.id);
    if (!c) return;
    const dy = c.el.getBoundingClientRect().top - anchor.y;
    if (dy) main.scrollTop += dy;
  }

  // Cards are keyed by email id. Unchanged cards are left alone; a changed one
  // (for example its task runs finished) is rebuilt with its open log, content,
  // inner scroll and focus carried over. A card with selected text waits.
  function renderFeed(list) {
    const ids = new Set(list.map((m) => m.id));
    for (const [id, c] of cards) {
      if (ids.has(id) || hasSelection(c.el) || mailCardOpen(c.el)) continue;
      c.el.remove(); cards.delete(id); fresh.delete(id);
    }
    if (!cards.size && !list.length) {
      if (!feed.querySelector(':scope > .empty')) feed.replaceChildren(h('div', { class: 'empty' },
        cat === 'primary' ? 'No mail processed yet. Only mail that arrives after an inbox is connected is processed.'
          : `No processed mail in ${INBOX_TABS.find((t) => t.id === cat).label} yet.`));
    } else feed.querySelector(':scope > .empty')?.remove();
    let prev = null, added = 0;
    for (const m of list) {
      const sig = JSON.stringify([m.subject, m.sender, m.snippet, m.runs]);
      let c = cards.get(m.id);
      if (!c) {
        c = { el: mailCard(m), sig };
        if (prev) prev.after(c.el); else feed.prepend(c.el);
        cards.set(m.id, c);
        if (!first) { fresh.add(m.id); c.el.classList.add('is-new'); added++; }
      } else if (c.sig !== sig && !hasSelection(c.el)) {
        const st = mailCardState(c.el);
        const el = mailCard(m, st);
        if (c.el.classList.contains('is-new')) el.classList.add('is-new');
        c.el.replaceWith(el);
        restoreMailCard(el, st);
        c = { el, sig };
        cards.set(m.id, c);
      }
      prev = c.el;
    }
    if (added) lastArrival = Date.now();
    placeDivider();
    updateTitle();
  }

  // The red bar sits under the newest unseen mail, above what was there before.
  function placeDivider() {
    let last = null;
    for (const el of feed.children) if (el.classList.contains('is-new')) last = el;
    let next = last && last.nextElementSibling;
    if (next === divider) next = divider.nextElementSibling;
    if (!last || !next) { divider.remove(); return; }
    if (last.nextElementSibling !== divider) last.after(divider);
  }

  function updateTitle() {
    document.title = fresh.size ? `(${fresh.size}) ${baseTitle}` : baseTitle;
  }

  function clearFresh() {
    fresh.clear();
    updateTitle();
    const seen = [...feed.querySelectorAll('.mail.is-new')];
    for (const el of seen) el.classList.add('seen');
    divider.classList.add('seen');
    setTimeout(() => keepScroll(() => {
      for (const el of seen) el.classList.remove('is-new', 'seen');
      divider.classList.remove('seen');
      placeDivider();
    }), 700);
  }

  function tick() {
    if (!main.isConnected) { stop(); return; }
    const now = Date.now();
    if (document.visibilityState === 'visible' && document.hasFocus()) { if (focusSince === null) focusSince = now; }
    else focusSince = null;
    if (fresh.size && focusSince !== null && now >= Math.max(focusSince + NEW_SEEN_AFTER_MS, lastArrival) + NEW_LINGER_MS) clearFresh();
    if (!loading && nextAt && now >= nextAt) load();
    for (const el of main.querySelectorAll('[data-ts]')) {
      const t = (el.dataset.pre || '') + fmtTime(el.dataset.ts || null);
      if (el.textContent !== t) el.textContent = t;
    }
    const secs = Math.max(0, Math.ceil((nextAt - now) / 1000));
    const text = loading ? 'Updating…' : failed ? `Update failed · retrying in ${secs}s` : `Next update in ${secs}s`;
    if (live.textContent !== text) live.textContent = text;
    live.classList.toggle('err', !loading && failed > 0);
  }

  const timer = setInterval(tick, 1000);
  const wake = () => tick();
  window.addEventListener('focus', wake);
  window.addEventListener('blur', wake);
  document.addEventListener('visibilitychange', wake);
  function stop() {
    clearInterval(timer);
    window.removeEventListener('focus', wake);
    window.removeEventListener('blur', wake);
    document.removeEventListener('visibilitychange', wake);
    document.title = baseTitle;
  }

  await load();
  if (target !== null && main.isConnected) await showTarget();

  // The linked email: open its run log in the list, or, when it is older than
  // the loaded list, show it pinned above it.
  async function showTarget() {
    let el = cards.get(target)?.el;
    if (!el) {
      try {
        const r = await api('GET', `/api/emails/${target}`);
        if (!main.isConnected) return;
        el = mailCard(r.email);
        pinned.replaceChildren(h('div', { class: 'pinned-head' }, h('span', { class: 'muted small' }, 'Linked email'),
          h('a', { href: cat === 'primary' ? '#/inbox' : `#/inbox/${cat}`, class: 'small' }, 'Close')), el);
      } catch (e) { toast(e.message, 'err'); return; }
    }
    if (el.querySelector('.runlog').classList.contains('hidden')) el.click();
    el.classList.add('flash');
    el.scrollIntoView({ block: 'start' });
    el.focus({ preventScroll: true });
  }
}

function hasSelection(el) {
  const sel = getSelection();
  return !!(sel && !sel.isCollapsed && (el.contains(sel.anchorNode) || el.contains(sel.focusNode)));
}

function inboxCard(i, every) {
  return h('div', { class: 'card accent-aqua' },
    h('div', { class: 'card-title' }, i.name),
    h('div', { class: 'card-sub' }, i.email),
    h('div', { class: 'chips' },
      h('span', { class: 'chip', dataset: { ts: i.last_polled_at || '', pre: 'checked ' } }, 'checked ' + fmtTime(i.last_polled_at)),
      h('span', { class: 'chip' }, `every ${every} min`),
      i.pending ? h('span', { class: 'chip pink' }, `${i.pending} queued`) : null,
      i.last_error ? h('span', { class: 'chip red', title: i.last_error }, 'error') : h('span', { class: 'chip lime' }, 'ok')),
    i.last_error ? h('div', { class: 'error-box mt mb0' }, i.last_error) : null);
}

function mailCardOpen(card) {
  return [...card.querySelectorAll('.runlog, .snippet')].some((el) => !el.classList.contains('hidden'));
}

function mailCardState(card) {
  const a = document.activeElement;
  return {
    log: !card.querySelector('.runlog').classList.contains('hidden'),
    snippet: !!card.querySelector('.snippet:not(.hidden)'),
    scroll: [...card.querySelectorAll('pre.response')].map((p) => p.scrollTop),
    focus: a === card ? 'card' : a && card.contains(a) && a.classList.contains('expand') ? 'toggle' : null,
  };
}

function restoreMailCard(card, st) {
  card.querySelectorAll('pre.response').forEach((p, i) => { if (st.scroll[i]) p.scrollTop = st.scroll[i]; });
  const f = st.focus === 'card' ? card : st.focus === 'toggle' ? card.querySelector('.expand') : null;
  if (f) f.focus({ preventScroll: true });
}

function mailCard(m, st) {
  st = st || {};
  const log = h('div', { class: `runlog${st.log ? '' : ' hidden'}` }, m.runs.length ? m.runs.map((r) => h('div', { class: 'run' },
    h('div', { class: 'run-name' }, r.task_name, ' ', h('span', { class: `chip ${STATUS_CHIP[r.status] || ''}` }, r.status)),
    r.log.map((s) => [
      h('div', { class: 'step-line' }, h('span', { class: 'n' }, s.step ? s.step + '.' : '↳'),
        h('span', {}, s.label), h('span', { class: `chip ${OUTCOME_CHIP[s.outcome] || ''}` }, s.outcome || '?'),
        h('span', { class: 'detail' }, s.detail || '', s.model ? ` · ${s.model}` : '', s.attachments ? ` · read ${s.attachments.join(', ')}` : '', s.warning ? ` · ${s.warning}` : '',
          s.usage ? h('span', { title: exactUsd(s.usage.cost_nanousd) }, ` · ${fmtNum(s.usage.input_tokens)} in / ${fmtNum(s.usage.output_tokens)} out · ${fmtUsd(s.usage.cost_nanousd)}`) : null),
        (r.ask_steps || []).includes(s.step) ? stepAsk(m, r, s) : null),
      s.response ? h('pre', { class: 'response' }, s.response) : null,
    ]))) : h('div', { class: 'muted small' }, 'No task ran on this email.'));
  const open = !!(m.snippet && st.snippet);
  const snippet = m.snippet ? h('div', { class: `snippet${open ? '' : ' hidden'}` }, m.snippet) : null;
  const toggle = snippet ? h('button', { type: 'button', class: 'ghost small expand', title: open ? 'Hide content' : 'Show content',
    'aria-label': open ? 'Hide content' : 'Show content', 'aria-expanded': String(open),
    onclick: (e) => {
      e.stopPropagation();
      const now = snippet.classList.toggle('hidden') === false;
      toggle.setAttribute('aria-expanded', String(now));
      toggle.title = now ? 'Hide content' : 'Show content';
      toggle.setAttribute('aria-label', toggle.title);
      syncChips();
    } }, icon(ICONS.chevron)) : null;
  // Collapsed, only runs that reached an agent or ran an action get a chip;
  // opening the content or the run log shows every run's chip.
  const chips = h('div', { class: 'chips' }, m.runs.map((r) =>
    h('span', { class: `chip ${STATUS_CHIP[r.status] || ''}${r.notable ? '' : ' extra'}` }, `${r.task_name}: ${r.status}`)));
  const syncChips = () => {
    const all = mailCardOpen(card);
    card.classList.toggle('all-runs', all);
    chips.classList.toggle('hidden', !all && !m.runs.some((r) => r.notable));
  };
  const toggleLog = () => { log.classList.toggle('hidden'); syncChips(); };
  const card = h('div', { class: 'card mail', tabindex: '0', dataset: { id: m.id },
    onclick: (e) => { if (!e.target.closest('pre, .snippet, .step-ask')) toggleLog(); },
    onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) toggleLog(); } },
  h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, m.subject || '(no subject)'),
    h('div', { class: 'mail-meta' }, h('span', { class: 'card-sub', dataset: { ts: m.created_at || '' } }, fmtTime(m.created_at)), toggle)),
  h('div', { class: 'card-sub' }, m.sender),
  snippet,
  chips,
  log);
  syncChips();
  return card;
}

// ── Follow-up sessions ──────────────────────────────────────────────────────

// Ask button (plus links to sessions already started) on an AI step of a run.
function stepAsk(m, r, s) {
  const mine = (r.sessions || []).filter((x) => x.step === s.step);
  return h('span', { class: 'step-ask' },
    mine.length ? h('a', { href: `#/sessions/${mine[0].id}`, class: 'chip aqua', title: 'Open the latest follow-up session about this step' },
      mine.length > 1 ? `${mine.length} sessions` : 'session') : null,
    h('button', { type: 'button', class: 'ghost small', title: 'Ask the model a follow-up question about this step',
      onclick: (e) => { e.stopPropagation(); askModal(m, r, s); } }, icon(ICONS.chat), 'Ask'));
}

const ASK_SUGGESTIONS = [
  'What in the email led you to this result?',
  'Which details weighed most, and what would have changed the outcome?',
  'How could I word my instructions so this is handled the way I want?',
];

async function askModal(m, r, s) {
  const q = h('textarea', { maxlength: 4000, placeholder: 'For example: Which parts of the email made you decide this?' });
  const sel = h('select', {}, h('option', { value: s.model || '' }, s.model ? `${s.model} (used by the step)` : 'Default model'));
  let picked = sel;
  getModels().then((ms) => {
    if (!ms.models.length) return;
    const ns = modelSelect(ms.models, s.model || ms.default_model);
    if (s.model) [...ns.options].find((o) => o.value === s.model)?.append(' · used by the step');
    sel.replaceWith(ns);
    picked = ns;
  }).catch(() => {});
  const body = h('div', {},
    h('div', { class: 'card-sub mb' }, `${r.task_name} · step ${s.step} ${s.label} · ${s.outcome}`),
    field('Question', q, 'The model sees what the step saw and its own reply, and knows this is a neutral request to explain, not a challenge.'),
    h('div', { class: 'chips ask-suggest' }, ASK_SUGGESTIONS.map((t) =>
      h('button', { type: 'button', class: 'chip', onclick: () => { q.value = t; q.focus(); } }, t))),
    h('div', { class: 'mt' }, field('Model', sel, 'Defaults to the model that ran the step. Follow-ups are billed like any other call.')));
  modal('Ask about this step', `About “${m.subject || '(no subject)'}”`, body, (close) => {
    const ask = h('button', { class: 'primary', onclick: () => withBusy(ask, async () => {
      if (!q.value.trim()) { toast('Write a question first.', 'err'); return; }
      try {
        const res = await api('POST', '/api/sessions', { run_id: r.id, step: s.step, question: q.value.trim(), model: picked.value || null });
        close();
        for (const n of res.notes || []) toast(`Note: ${n}.`);
        location.hash = `#/sessions/${res.id}`;
      } catch (e) { toast(e.message, 'err'); }
    }) }, 'Ask');
    return [h('button', { onclick: close }, 'Cancel'), ask];
  });
  q.focus();
}

async function viewSessions(main, rest) {
  if (rest[0]) return viewSession(main, Number(rest[0]));
  const list = h('div', {});
  page(main, 'Sessions', 'Follow-up questions about AI steps. Start one with Ask on a step in the Inbox run log.', null, list);
  let data;
  try { data = await api('GET', '/api/sessions'); } catch (e) { toast(e.message, 'err'); return; }
  if (!data.sessions.length) {
    list.replaceChildren(h('div', { class: 'empty' }, 'No sessions yet. Open a run log in the ', h('a', { href: '#/inbox' }, 'Inbox'),
      ' and press Ask on an AI step to ask why it decided what it did.'));
    return;
  }
  list.replaceChildren(...data.sessions.map((x) => h('a', { class: 'card accent-aqua session-link', href: `#/sessions/${x.id}` },
    h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, x.title || '(untitled)'),
      h('span', { class: 'card-sub', dataset: { ts: x.updated_at || '' } }, fmtTime(x.updated_at))),
    h('div', { class: 'card-sub' }, x.email_subject || '(no subject)'),
    h('div', { class: 'chips' }, h('span', { class: 'chip' }, x.task_name), h('span', { class: 'chip lime' }, `${x.step}. ${x.step_label}`),
      h('span', { class: 'chip' }, `${Math.ceil(x.messages / 2)} question${x.messages > 2 ? 's' : ''}`)))));
}

function sessionMessage(m) {
  const you = m.role === 'user';
  return h('div', { class: `msg ${you ? 'msg-user' : 'msg-bot'}` },
    h('div', { class: 'msg-head' }, you ? 'You' : (m.model || 'model'),
      h('span', { class: 'muted' }, ' · ', fmtTime(m.created_at)),
      m.usage ? h('span', { class: 'muted', title: exactUsd(m.usage.cost_nanousd) },
        ` · ${fmtNum(m.usage.input_tokens)} in / ${fmtNum(m.usage.output_tokens)} out · ${fmtUsd(m.usage.cost_nanousd)}`) : null),
    h('div', { class: 'msg-text' }, m.text));
}

async function viewSession(main, id) {
  let s;
  try { s = await api('GET', `/api/sessions/${id}`); } catch (e) { toast(e.message, 'err'); location.hash = '#/sessions'; return; }
  const c = s.context;
  const thread = h('div', { class: 'thread' });
  const q = h('textarea', { maxlength: 4000, placeholder: 'Ask a follow-up question… (Ctrl+Enter sends)' });
  const lastModel = () => [...s.messages].reverse().find((m) => m.role === 'assistant' && m.model)?.model || c.model || '';
  let sel = h('select', {}, h('option', { value: lastModel() }, lastModel() || 'Default model'));
  const selBox = h('div', { class: 'grow' }, sel);
  getModels().then((ms) => { if (ms.models.length) { const ns = modelSelect(ms.models, lastModel() || ms.default_model); sel.replaceWith(ns); sel = ns; } }).catch(() => {});
  const send = h('button', { class: 'primary', onclick: () => withBusy(send, ask) }, 'Send');
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !send.disabled) { e.preventDefault(); send.click(); } });

  function draw() {
    thread.replaceChildren(...s.messages.map(sessionMessage));
  }
  async function ask() {
    const text = q.value.trim();
    if (!text) { toast('Write a question first.', 'err'); return; }
    const pending = [sessionMessage({ role: 'user', text, created_at: new Date().toISOString() }),
      h('div', { class: 'msg msg-bot pending' }, h('span', { class: 'spin' }), ' Thinking…')];
    thread.append(...pending);
    main.scrollTop = main.scrollHeight;
    try {
      s = await api('POST', `/api/sessions/${id}/messages`, { question: text, model: sel.value || null });
      q.value = '';
      for (const n of s.notes || []) toast(`Note: ${n}.`);
    } catch (e) {
      toast(e.message, 'err');
    }
    draw();
    main.scrollTop = main.scrollHeight;
  }
  async function remove() {
    if (!await confirmDialog('Delete session', 'Delete this follow-up session and its messages? The task run is not affected.', 'Delete', true)) return;
    try { await api('DELETE', `/api/sessions/${id}`); location.hash = '#/sessions'; } catch (e) { toast(e.message, 'err'); }
  }

  const seen = c.full ? h('details', { class: 'step-seen' }, h('summary', {}, 'What the step saw'),
    h('div', { class: 'hint' }, 'The exact system prompt and message the step sent. Follow-ups resend these.'),
    h('pre', { class: 'response' }, c.system || ''), h('pre', { class: 'response' }, c.user || '')) : null;
  page(main, s.title || 'Session', `${s.task_name} · step ${s.step} ${s.step_label}`,
    [h('button', { onclick: () => { location.hash = '#/sessions'; } }, 'All sessions'), h('button', { class: 'danger', onclick: remove }, 'Delete')],
    h('div', { class: 'card accent-lime' },
      h('div', { class: 'card-title' }, s.email_subject || '(no subject)'),
      h('div', { class: 'card-sub' }, s.email_sender),
      h('div', { class: 'chips' }, h('span', { class: `chip ${OUTCOME_CHIP[c.outcome] || ''}` }, c.outcome || '?'),
        c.detail ? h('span', { class: 'chip' }, c.detail) : null, c.model ? h('span', { class: 'chip' }, c.model) : null,
        c.attachments.length ? h('span', { class: 'chip' }, 'read ' + c.attachments.join(', ')) : null,
        s.run_id ? null : h('span', { class: 'chip pink', title: 'The task run was deleted; this session keeps its own copy.' }, 'run deleted')),
      h('div', { class: 'small muted mt' }, 'Step reply'),
      h('pre', { class: 'response flush' }, c.response || '(no reply recorded)'),
      seen,
      c.full ? null : h('div', { class: 'callout mt mb0' }, 'This run is from before xMender kept full prompts. The model only gets the sender, subject, a short snippet and the reply above, so it cannot see the full email. ', docsLink('sessions/older-runs', 'More'))),
    thread,
    h('div', { class: 'card composer' }, q, h('div', { class: 'btn-row mt' }, selBox, send)));
  draw();
  main.scrollTop = main.scrollHeight;
  q.focus({ preventScroll: true });
}

// ── Integrations ────────────────────────────────────────────────────────────

async function viewIntegrations(main) {
  let data;
  try { data = await api('GET', '/api/integrations'); } catch (e) { toast(e.message, 'err'); return; }
  const reload = () => viewIntegrations(main);

  const anth = data.anthropic;
  const anthCard = h('div', { class: 'card accent-pink' },
    h('div', { class: 'card-head' },
      h('div', {}, h('div', { class: 'card-title' }, 'Anthropic API'),
        h('div', { class: 'card-sub' }, anth
          ? ['Key ', revealText(anth.key_prefix + '•'.repeat(Math.max(4, anth.key_hint.length - anth.key_prefix.length)), anth.key_hint, 'key hint')]
          : 'Not connected. Needed for every agent step.')),
      h('button', { class: anth ? '' : 'primary', onclick: () => anthropicModal(reload) }, anth ? 'Replace key' : 'Connect')),
    anth ? h('div', { class: 'chips' }, h('span', { class: 'chip lime' }, 'connected')) : null);

  const gmailCards = data.gmail.map((g) => h('div', { class: 'card accent-aqua' },
    h('div', { class: 'card-head' },
      h('div', {}, h('div', { class: 'card-title' }, g.name), h('div', { class: 'card-sub' }, gmailSub(g))),
      h('div', { class: 'btn-row' },
        h('button', { class: 'small', onclick: () => gmailModal(data.defaults, g, reload) }, 'Edit'),
        h('button', { class: 'small danger', onclick: () => deleteIntegration(g.id, g.name, reload) }, 'Delete'))),
    h('div', { class: 'chips' },
      h('span', { class: 'chip' }, `IMAP ${g.imap_host}:${g.imap_port}`),
      h('span', { class: 'chip' }, `SMTP ${g.smtp_host}:${g.smtp_port} SSL`),
      g.last_error ? h('span', { class: 'chip red', title: g.last_error }, 'poll error') : null),
    h('div', { class: 'mt' }, switchEl(g.smtp_enabled, async (on, input) => {
      input.disabled = true;
      try {
        await api('PATCH', `/api/integrations/gmail/${g.id}/smtp`, { enabled: on });
        toast(on ? 'Sending enabled (SMTP login verified).' : 'Sending disabled. Settings kept.', 'ok');
      } catch (e) { input.checked = !on; toast(e.message, 'err'); }
      input.disabled = false;
    }, 'Sending (SMTP)'))));

  const discordCards = data.discord.map((d) => h('div', { class: 'card accent-lime' },
    h('div', { class: 'card-head' },
      h('div', {}, h('div', { class: 'card-title' }, d.name), h('div', { class: 'card-sub' }, d.url_hint)),
      h('div', { class: 'btn-row' },
        h('button', { class: 'small', onclick: () => discordModal(d, reload) }, 'Edit'),
        h('button', { class: 'small danger', onclick: () => deleteIntegration(d.id, d.name, reload) }, 'Delete')))));

  const httpCards = (data.http || []).map((w) => h('div', { class: 'card accent-pink' },
    h('div', { class: 'card-head' },
      h('div', {}, h('div', { class: 'card-title' }, w.name), h('div', { class: 'card-sub' }, `${w.method} ${w.url_hint}`)),
      h('div', { class: 'btn-row' },
        h('button', { class: 'small', onclick: () => httpModal(w, reload) }, 'Edit'),
        h('button', { class: 'small danger', onclick: () => deleteIntegration(w.id, w.name, reload) }, 'Delete'))),
    w.headers.length ? h('div', { class: 'chips' }, w.headers.map((n) => h('span', { class: 'chip' }, n))) : null));

  page(main, 'Integrations', 'Every integration is tested before it is saved.', null,
    h('h2', {}, h('span', { class: 'dot pink' }), 'LLM access'), anthCard,
    h('h2', {}, h('span', { class: 'dot' }), 'Gmail', h('button', { class: 'small', onclick: () => gmailModal(data.defaults, null, reload) }, '+ Add Gmail')),
    gmailCards.length ? gmailCards : h('div', { class: 'empty' }, 'No Gmail inbox connected.'),
    h('h2', {}, h('span', { class: 'dot lime' }), 'Discord webhooks', h('button', { class: 'small', onclick: () => discordModal(null, reload) }, '+ Add webhook')),
    discordCards.length ? discordCards : h('div', { class: 'empty' }, 'No Discord webhook connected.'),
    h('h2', {}, h('span', { class: 'dot pink' }), 'HTTP webhooks', h('button', { class: 'small', onclick: () => httpModal(null, reload) }, '+ Add HTTP webhook')),
    httpCards.length ? httpCards : h('div', { class: 'empty' }, 'No HTTP webhook yet. Use one to send mail data to ntfy, Slack, Home Assistant or your own service.'));
}

// Address and From name, each with its own eye. From is omitted when it would
// just repeat the address (no display name set).
function gmailSub(g) {
  const name = (g.display_name || '').trim();
  const addr = revealText(g.email_masked, g.email, 'address');
  if (!name || name.toLowerCase() === (g.email || '').toLowerCase()) return addr;
  return h('span', { class: 'gmail-sub' }, addr, h('span', {}, '· From:'),
    revealText(g.display_name_masked, g.display_name, 'From name'));
}

async function deleteIntegration(id, name, reload) {
  if (!(await confirmDialog('Delete integration', `Delete "${name}"? Its stored credentials are removed.`, 'Delete', true))) return;
  try { await api('DELETE', `/api/integrations/${id}`); toast('Deleted.', 'ok'); reload(); } catch (e) { toast(e.message, 'err'); }
}

function anthropicModal(reload) {
  const key = h('input', { type: 'password', autocomplete: 'off', placeholder: 'sk-ant-…' });
  const err = h('p', { class: 'error-box hidden' });
  modal('Anthropic API', 'The key is checked by listing the models it can use. No tokens are spent.',
    h('div', {}, err, field('API key', key, h('span', {}, 'Create one at ', h('a', { href: 'https://platform.claude.com/settings/keys', target: '_blank', rel: 'noopener noreferrer' }, 'platform.claude.com'), '.'))),
    (close) => [
      h('button', { onclick: close }, 'Cancel'),
      h('button', { class: 'primary', onclick: (e) => withBusy(e.currentTarget, async () => {
        err.classList.add('hidden');
        try {
          const r = await api('POST', '/api/integrations/anthropic', { api_key: key.value });
          toast(`Connected. ${r.model_count} models available.`, 'ok');
          close(); reload();
        } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
      }) }, 'Test & save'),
    ]);
}

function gmailModal(defaults, g, reload) {
  const v = (x, d) => (g && g[x] !== undefined && g[x] !== null ? g[x] : d);
  const f = {
    name: h('input', { type: 'text', value: v('name', 'xMender'), maxlength: 128 }),
    email: h('input', { type: 'email', value: g ? g.email_masked : '', placeholder: 'you@gmail.com', autocomplete: 'off', readonly: !!g }),
    display_name: h('input', { type: 'text', value: v('display_name', ''), maxlength: 128 }),
    password: h('input', { type: 'password', autocomplete: 'off', placeholder: g ? '(unchanged)' : 'xxxx xxxx xxxx xxxx' }),
    smtp_enabled: h('input', { type: 'checkbox', checked: v('smtp_enabled', false) }),
    imap_host: h('input', { type: 'text', value: v('imap_host', defaults.imap_host) }),
    imap_port: h('input', { type: 'number', value: v('imap_port', defaults.imap_port), min: 1, max: 65535 }),
    smtp_host: h('input', { type: 'text', value: v('smtp_host', defaults.smtp_host) }),
    smtp_port: h('input', { type: 'number', value: v('smtp_port', defaults.smtp_port), min: 1, max: 65535 }),
  };
  const url = defaults.app_passwords_url;
  const pasteBtn = h('button', { type: 'button', title: 'Paste from clipboard', onclick: async () => {
    try {
      f.password.value = (await navigator.clipboard.readText()).trim();
      toast('Pasted from clipboard.', 'ok');
    } catch (_) { toast('Clipboard access was blocked by the browser; paste with Ctrl+V instead.', 'err'); }
  } }, 'Paste');
  if (!navigator.clipboard || !navigator.clipboard.readText) pasteBtn.disabled = true;

  // Editing: keep the stored address masked unless revealed or replaced.
  let emailEdited = !g;
  const emailReveal = g ? holdToReveal((on) => { if (!emailEdited) f.email.value = on ? g.email : g.email_masked; }, 'address') : null;
  const emailChange = g ? h('button', { type: 'button', onclick: (e) => {
    emailEdited = true; f.email.readOnly = false; f.email.value = ''; f.email.placeholder = 'you@gmail.com';
    emailReveal.remove(); e.currentTarget.remove(); f.email.focus();
  } }, 'Change') : null;

  const advanced = h('div', { class: 'hidden' },
    h('div', { class: 'grid-2' }, field('IMAP host', f.imap_host), field('IMAP port (SSL)', f.imap_port)),
    h('div', { class: 'grid-2' }, field('SMTP host', f.smtp_host), field('SMTP port (SSL)', f.smtp_port)));
  const err = h('p', { class: 'error-box hidden' });

  const body = h('div', {}, err,
    field('Name', f.name, 'Display name for xMender itself.'),
    field('Gmail address', g ? h('div', { class: 'input-row' }, f.email, emailReveal, emailChange) : f.email,
      'Plain address, no + alias. Used as the From address when sending.'),
    field('Display name', f.display_name, 'Shown in the From field. Empty = the address itself.'),
    h('div', { class: 'callout aqua' },
      'Use an App Password made for xMender, not your Google password. 2-Step Verification must be on.',
      h('div', { class: 'btn-row mt' },
        h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open App Passwords ↗'),
        h('button', { type: 'button', onclick: async () => {
          try { await navigator.clipboard.writeText(url); toast('Link copied.', 'ok'); }
          catch (_) { toast(`Copy failed; the link is ${url}`, 'err'); }
        } }, 'Copy link'))),
    field('App password', h('div', { class: 'input-row' }, f.password, pasteBtn), g ? 'Leave empty to keep the stored one.' : 'Spaces are removed automatically.'),
    h('div', { class: 'field' }, h('label', { class: 'check' }, f.smtp_enabled, 'Enable sending (SMTP)'),
      h('div', { class: 'hint' }, 'Optional. Can be toggled later without re-entering anything.')),
    h('button', { type: 'button', class: 'ghost small', onclick: () => advanced.classList.toggle('hidden') }, 'Server settings ▾'),
    advanced,
    h('p', { class: 'small muted mt' }, 'Saving logs in to IMAP', ' (and SMTP if sending is on) to check the details. No email is sent.'));

  const payload = (save) => ({
    id: g ? g.id : null, save,
    name: f.name.value, email: emailEdited ? f.email.value : g.email, display_name: f.display_name.value,
    password: f.password.value || null, smtp_enabled: f.smtp_enabled.checked,
    imap_host: f.imap_host.value, imap_port: Number(f.imap_port.value),
    smtp_host: f.smtp_host.value, smtp_port: Number(f.smtp_port.value),
  });
  const run = (save, close) => async (e) => withBusy(e.currentTarget, async () => {
    err.classList.add('hidden');
    try {
      await api('POST', '/api/integrations/gmail', payload(save));
      if (save) { toast('Gmail connected. Only new mail from now on is processed.', 'ok'); close(); reload(); }
      else toast('Connection test passed.', 'ok');
    } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
  });
  modal(g ? 'Edit Gmail' : 'Connect Gmail', 'IMAP for receiving, SMTP (optional) for sending.', body, (close) => [
    h('button', { onclick: close }, 'Cancel'),
    h('button', { class: 'ternary', onclick: run(false, close) }, 'Test only'),
    h('button', { class: 'primary', onclick: run(true, close) }, 'Test & save'),
  ]);
}

function discordModal(d, reload) {
  const name = h('input', { type: 'text', value: d ? d.name : 'xMender', maxlength: 128 });
  const url = h('input', { type: 'url', autocomplete: 'off', placeholder: d ? '(unchanged)' : 'https://discord.com/api/webhooks/…' });
  const err = h('p', { class: 'error-box hidden' });
  modal(d ? 'Edit Discord webhook' : 'Connect Discord webhook',
    'Channel settings → Integrations → Webhooks → New Webhook → Copy Webhook URL.',
    h('div', {}, err,
      field('Name', name, 'Label for this webhook inside xMender. Messages use the name and avatar set on the webhook in Discord.'),
      field('Webhook URL', url, (d ? 'Leave empty to keep the stored one. ' : '') + 'Old discordapp.com and /api/vNN URLs are accepted and normalised. For a forum channel, add ?thread_id=… or a new thread is created per message.')),
    (close) => [
      h('button', { onclick: close }, 'Cancel'),
      h('button', { class: 'primary', onclick: () => {
        err.classList.add('hidden');
        discordTestChoice(async (mode) => {
          try {
            const r = await api('POST', '/api/integrations/discord', { id: d ? d.id : null, name: name.value, url: url.value || null, test: mode });
            toast(r.tested ? 'Test message sent and webhook saved.' : 'Webhook saved without testing.', 'ok');
            close(); reload();
          } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
        });
      } }, 'Save…'),
    ]);
}

function httpModal(w, reload) {
  const name = h('input', { type: 'text', value: w ? w.name : '', maxlength: 128, placeholder: 'e.g. ntfy phone' });
  const url = h('input', { type: 'url', autocomplete: 'off', placeholder: w ? '(unchanged)' : 'https://ntfy.sh/my-topic' });
  const method = choice([['POST', 'POST'], ['PUT', 'PUT']], w ? w.method : 'POST', () => {});
  const headers = (w ? w.headers : []).map((n) => ({ name: n, value: '', stored: true }));
  const rows = h('div', { class: 'field-rows' });
  const draw = () => rows.replaceChildren(...headers.map((hd, i) => h('div', { class: 'header-row' },
    h('input', { type: 'text', value: hd.name, placeholder: 'Authorization', 'aria-label': 'Header name', oninput: (e) => { hd.name = e.target.value; } }),
    h('input', { type: 'password', autocomplete: 'off', value: hd.value, placeholder: hd.stored ? '(unchanged)' : 'Bearer …', 'aria-label': 'Header value',
      oninput: (e) => { hd.value = e.target.value; } }),
    h('button', { type: 'button', class: 'ghost small', title: 'Remove header', 'aria-label': 'Remove header', onclick: () => { headers.splice(i, 1); draw(); } }, '✕'))));
  draw();
  const err = h('p', { class: 'error-box hidden' });
  modal(w ? 'Edit HTTP webhook' : 'Add HTTP webhook',
    'Tasks can send JSON or text to this URL with the "HTTP webhook" step.',
    h('div', {}, err,
      field('Name', name, 'Label inside xMender.'),
      h('div', { class: 'grid-url' }, field('URL', url, (w ? 'Leave empty to keep the stored one. ' : '') + 'Treated as a secret. Redirects are not followed. Addresses on this machine or the local network are blocked unless the server owner allows them.'), field('Method', method)),
      field('Headers', h('div', {}, rows, h('button', { type: 'button', class: 'small', onclick: () => { headers.push({ name: '', value: '' }); draw(); } }, '+ Add header')),
        'Optional, e.g. Authorization. Values are stored encrypted and never shown again; leave a stored value empty to keep it.')),
    (close) => [
      h('button', { onclick: close }, 'Cancel'),
      h('button', { class: 'primary', onclick: () => {
        err.classList.add('hidden');
        httpTestChoice(async (mode) => {
          try {
            const r = await api('POST', '/api/integrations/http', {
              id: w ? w.id : null, name: name.value, url: url.value || null, method: method.value, test: mode,
              headers: headers.filter((x) => x.name.trim()).map((x) => ({ name: x.name, value: x.value })),
            });
            toast(r.tested ? 'Test request sent and webhook saved.' : 'Webhook saved without testing.', 'ok');
            close(); reload();
          } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
        });
      } }, 'Save…'),
    ]);
}

function httpTestChoice(done) {
  modal('Send a test request?', null, h('div', {},
    h('div', { class: 'callout' },
      h('strong', {}, 'A real request will be sent. '),
      'The test sends a small JSON body ', h('code', {}, '{"xmender": "test", "message": "…"}'),
      ' to the URL. Any 2xx answer counts as working.'),
    h('p', { class: 'small muted' }, 'Skipping still checks that the address is allowed, but not that the endpoint answers.')),
  (close) => [
    h('button', { onclick: close }, 'Cancel'),
    h('button', { class: 'ternary', onclick: (e) => withBusy(e.currentTarget, async () => { await done('skip'); close(); }) }, 'Skip test & save'),
    h('button', { class: 'primary', onclick: (e) => withBusy(e.currentTarget, async () => { await done('send'); close(); }) }, 'Send test & save'),
  ]);
}

function discordTestChoice(done) {
  modal('Test the webhook?', null, h('div', {},
    h('div', { class: 'callout' },
      h('strong', {}, 'A real message will be posted. '),
      'Discord webhooks can only be verified by sending to them. Testing posts one embed titled ',
      h('code', {}, 'xMender Notification'), " into the webhook's channel, under the webhook's own name, visible to everyone there."),
    h('p', { class: 'small muted' }, 'Skipping saves without any check; a wrong URL only shows up when a task first tries to send.')),
  (close) => [
    h('button', { onclick: close }, 'Cancel'),
    h('button', { class: 'ternary', onclick: (e) => withBusy(e.currentTarget, async () => { await done('skip'); close(); }) }, 'Skip test & save'),
    h('button', { class: 'primary', onclick: (e) => withBusy(e.currentTarget, async () => { await done('send'); close(); }) }, 'Send test & save'),
  ]);
}

// ── Models ──────────────────────────────────────────────────────────────────

let modelCache = null;
async function getModels(refresh) {
  if (!modelCache || refresh) modelCache = await api('GET', '/api/llm/models' + (refresh ? '?refresh=true' : ''));
  return modelCache;
}

function modelSelect(models, value, defaultLabel) {
  const sel = h('select', {},
    defaultLabel ? h('option', { value: '' }, defaultLabel) : null,
    models.map((m) => h('option', { value: m.id }, `${m.display_name} (${m.id})`)));
  if (value && !models.some((m) => m.id === value)) sel.append(h('option', { value }, `${value} (not offered by provider)`));
  sel.value = value || '';
  return sel;
}

// ── Tasks ───────────────────────────────────────────────────────────────────

async function viewTasks(main, rest) {
  if (rest[0]) return viewTaskEditor(main, rest[0]);
  let data, meta;
  try { [data, meta] = await Promise.all([api('GET', '/api/tasks'), api('GET', '/api/tasks/meta')]); } catch (e) { toast(e.message, 'err'); return; }
  const inbox = Object.fromEntries(meta.gmail.map((g) => [g.id, g]));
  const label = Object.fromEntries(meta.step_types.map((s) => [s.type, s.label]));
  const group = Object.fromEntries(meta.step_types.map((s) => [s.type, s.group]));
  const newBtn = h('button', { class: 'primary', onclick: () => { location.hash = '#/tasks/new'; } }, '+ New task');
  if (!meta.gmail.length) newBtn.disabled = true;

  const byId = Object.fromEntries(data.tasks.map((t) => [t.id, t]));
  const statusLabel = Object.fromEntries(meta.chain_statuses.map((s) => [s.key, s.label]));
  page(main, 'Tasks', 'Each new email runs through every enabled task of its inbox, step by step. A filter that does not match ends the task unless it is set to continue. A task can run after another one, depending on how that one ended.', newBtn,
    !meta.gmail.length ? h('div', { class: 'callout aqua' }, 'Connect a Gmail inbox first. ', can('integrations') ? h('a', { href: '#/integrations' }, 'Go to Integrations') : null) : null,
    data.tasks.length ? chainOrder(data.tasks).map(({ task: t, depth }) => h('div', { class: `card accent-${t.enabled ? 'lime' : 'aqua'}${depth ? ' chained depth-' + Math.min(depth, 4) : ''}` },
      h('div', { class: 'card-head' },
        h('div', {}, h('div', { class: 'card-title' }, t.name),
          h('div', { class: 'card-sub' }, inbox[t.gmail_integration_id] ? inbox[t.gmail_integration_id].email : 'unknown inbox'),
          t.depends_on && byId[t.depends_on.task_id] ? h('div', { class: 'card-sub chain-line' }, '↳ after ',
            h('span', { class: 'chip-name' }, byId[t.depends_on.task_id].name),
            ' ' + listOr(t.depends_on.status.map((k) => statusLabel[k] || k)),
            byId[t.depends_on.task_id].enabled ? null : h('span', { class: 'chip pink' }, 'paused')) : null),
        h('div', { class: 'btn-row' },
          t.broken ? h('span', { class: 'chip red', title: t.broken }, 'needs fixing') : null,
          switchEl(t.enabled, async (on, input) => {
            input.disabled = true;
            try { await api('PUT', `/api/tasks/${t.id}`, { ...t, enabled: on }); t.enabled = on; toast(on ? 'Task enabled.' : 'Task paused.', 'ok'); }
            catch (e) { input.checked = !on; toast(e.message, 'err'); }
            input.disabled = false;
          }, 'Enabled'),
          h('button', { class: 'small', title: 'New task that runs after this one', onclick: () => { location.hash = `#/tasks/new?after=${t.id}`; } }, '+ Then'),
          h('button', { class: 'small', onclick: () => { location.hash = `#/tasks/${t.id}`; } }, 'Edit'),
          h('button', { class: 'small danger', onclick: async () => {
            if (data.tasks.some((x) => x.depends_on && x.depends_on.task_id === t.id)) { toast('Other tasks run after this one. Change or delete them first.', 'err'); return; }
            if (!(await confirmDialog('Delete task', `Delete "${t.name}"? Past activity stays visible.`, 'Delete', true))) return;
            try { await api('DELETE', `/api/tasks/${t.id}`); toast('Task deleted.', 'ok'); viewTasks(main, []); } catch (e) { toast(e.message, 'err'); }
          } }, 'Delete'))),
      t.broken ? h('div', { class: 'error-box mt mb0' }, 'Paused until fixed: ', t.broken) : null,
      h('div', { class: 'chips' }, t.steps.map((s, i) => h('span', { class: 'chip ' + (GROUP_CHIP[group[s.type]] || '') }, `${i + 1}. ${label[s.type] || s.type}`)))))
      : h('div', { class: 'empty' }, 'No tasks yet.'));
}

// Tasks with chained ones right below their parent, as {task, depth}.
function chainOrder(tasks) {
  const ids = new Set(tasks.map((t) => t.id));
  const parentOf = (t) => (t.depends_on && ids.has(t.depends_on.task_id) ? t.depends_on.task_id : null);
  const out = [];
  const seen = new Set();
  const visit = (t, depth) => {
    if (seen.has(t.id)) return;
    seen.add(t.id);
    out.push({ task: t, depth });
    tasks.filter((x) => parentOf(x) === t.id).forEach((x) => visit(x, depth + 1));
  };
  tasks.filter((t) => parentOf(t) === null).forEach((t) => visit(t, 0));
  tasks.forEach((t) => visit(t, 0)); // anything left (should not happen: loops are refused)
  return out;
}

// Named steps of the tasks a chained task runs after, oldest ancestor first.
function chainSteps(tasks, parentId) {
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
  const chain = [];
  for (let cur = byId[parentId]; cur && !chain.includes(cur); cur = cur.depends_on && byId[cur.depends_on.task_id]) chain.push(cur);
  const out = new Map();
  for (const t of chain.reverse()) for (const s of t.steps) if (s.name) out.set(s.name, { ...s, fromTask: t.name });
  return [...out.values()];
}

function chainDescendants(tasks, id) {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of tasks) if (t.depends_on && out.has(t.depends_on.task_id) && !out.has(t.id)) { out.add(t.id); grew = true; }
  }
  return out;
}

function listOr(items) { return items.length > 1 ? items.slice(0, -1).join(', ') + ' or ' + items[items.length - 1] : items[0] || ''; }

const GROUP_CHIP = { filter: 'aqua', agent: 'lime', action: 'pink' };
const STEP_DEFAULTS = {
  filter_builtin: () => ({ from: '', to: '', subject: '', has_words: '', not_words: '', regex: false, has_attachment: null,
    attachment_ext: '', attachment_name: '', attachment_type: '', attachment_min_kb: null, attachment_max_kb: null }),
  filter_bulk: () => ({ kinds: ['newsletter', 'bulk', 'noreply'] }),
  filter_gmail: () => ({ categories: ['primary'], labels: '' }),
  filter_time: () => ({ days: [0, 1, 2, 3, 4], start: '09:00', end: '17:00', timezone: '' }),
  filter_sender: () => ({ mode: 'first_time', count: 3, days: 7 }),
  filter_phishing: () => ({ kinds: ['auth_fail', 'reply_to_mismatch', 'name_has_address'], min_signals: 1, brands: '' }),
  filter_agent: () => ({ instructions: '', model: null }),
  classify_agent: () => ({ labels: [{ name: 'invoice', description: 'Bills and payment requests' }, { name: 'personal', description: 'Written by a real person to me' }], instructions: '', model: null }),
  extract_agent: () => ({ fields: [{ name: 'amount', type: 'number', description: 'Total amount to pay', required: false }], instructions: '', model: null }),
  webhook_agent: () => ({ instructions: '', model: null, discord_integration_id: null }),
  http_post: () => ({ http_integration_id: null, mode: 'json',
    body: '{\n  "subject": "{{email.subject}}",\n  "from": "{{email.from_addr}}",\n  "snippet": "{{email.snippet}}"\n}' }),
  template_post: () => ({ discord_integration_id: null, title: 'xMender: {{email.subject | clip:200}}',
    body: '**From:** {{email.from}}\n\n{{email.snippet}}', footer: '' }),
  dashboard_agent: () => ({ instructions: '', model: null }),
  dashboard_post: () => ({ title: '', body: '**From:** {{email.from}}\n\n{{email.snippet}}' }),
};
// Default step names on add; a number is appended when taken.
const STEP_NAME_BASE = { filter_builtin: 'filter', filter_bulk: 'bulk', filter_gmail: 'gmail', filter_time: 'hours', filter_sender: 'sender', filter_phishing: 'phishing', filter_agent: 'ai_filter', webhook_agent: 'notify', template_post: 'post', dashboard_agent: 'dash_note', dashboard_post: 'dash_post', extract_agent: 'extract', classify_agent: 'category', http_post: 'http' };
// Output fields per type, mirroring the server. Filters also output `matched`.
const STEP_OUTPUTS = {
  filter_bulk: () => ['signals'],
  filter_gmail: () => ['category', 'labels'],
  filter_time: () => ['local_time'],
  filter_sender: () => ['seen_count'],
  filter_phishing: () => ['signals', 'count'],
  classify_agent: () => ['label', 'reason'],
  http_post: () => ['status'],
  extract_agent: (c) => (c.fields || []).map((f) => (f.name || '').trim().toLowerCase()).filter(Boolean),
};
const COND_OPS = [['equals', 'equals'], ['not_equals', 'does not equal'], ['contains', 'contains'],
  ['in', 'is one of'], ['not_in', 'is not one of'], ['is_set', 'is set'], ['is_empty', 'is empty']];
const VALUE_OPS = ['equals', 'not_equals', 'contains', 'in', 'not_in'];

const EMAIL_FIELDS = ['from', 'from_name', 'from_addr', 'to', 'cc', 'subject', 'date', 'snippet', 'body', 'attachments', 'attachment_count', 'category', 'labels'];

// Clickable placeholders for template fields. Inserts into the template
// field that last had focus.
function templateHelp(env) {
  const prior = [...env.inherited, ...env.task.steps.slice(0, env.idx).filter((s) => s.name)];
  const vars = [...EMAIL_FIELDS.map((f) => `email.${f}`),
    ...prior.flatMap((s) => stepOutputs(s, env).map((f) => `${s.name}.${f}`))];
  const insert = (v) => {
    const el = env.lastTemplate;
    if (!el) { toast('Click into a template field first.', 'err'); return; }
    const text = `{{${v}}}`;
    const at = el.selectionStart ?? el.value.length;
    el.value = el.value.slice(0, at) + text + el.value.slice(el.selectionEnd ?? at);
    el.dispatchEvent(new Event('input'));
    el.focus();
    el.selectionStart = el.selectionEnd = at + text.length;
  };
  return h('details', { class: 'tpl-help' },
    h('summary', {}, 'Placeholders'),
    h('div', { class: 'chips' }, vars.map((v) => h('button', { type: 'button', class: 'chip', onclick: () => insert(v) }, v))),
    h('div', { class: 'hint' }, 'Write {{step.field}} to insert a value. Modifiers: {{email.body | clip:500}}, {{x.y | default:none}}, | oneline, | upper, | lower, and | plain or | markdown for {{email.body}}. Name an earlier step to use its outputs; a chained task can also use the named steps of the tasks it runs after.'),
    h('div', { class: 'tpl-docs' }, h('button', { type: 'button', class: 'small', onclick: () => openDocs('placeholders') }, icon(ICONS.docs), 'Open placeholder docs')));
}

function templateInput(c, key, env, multiline, placeholder) {
  const el = multiline ? h('textarea', { placeholder }) : h('input', { type: 'text', placeholder });
  el.value = c[key] || '';
  el.addEventListener('focus', () => { env.lastTemplate = el; });
  return bindIn(c, key, el);
}

function stepOutputs(step, env) {
  const out = STEP_OUTPUTS[step.type] ? STEP_OUTPUTS[step.type](step.config || {}) : [];
  return env.groupOf[step.type] === 'filter' ? ['matched', ...out] : out;
}

function bindIn(c, key, el, conv) {
  el.addEventListener('input', () => { c[key] = conv ? conv(el.value) : el.value; });
  return el;
}

function choice(options, value, onchange) {
  const sel = h('select', {}, options.map(([v, l]) => h('option', { value: v }, l)));
  sel.value = value;
  sel.addEventListener('change', () => onchange(sel.value));
  return sel;
}

// Checkboxes for a list-valued config key; items are {key, label}.
function checkList(items, c, key) {
  if (!Array.isArray(c[key])) c[key] = [];
  return h('div', { class: 'check-list' }, items.map((it) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: c[key].includes(it.key), onchange: (e) => {
      c[key] = e.target.checked ? [...new Set([...c[key], it.key])] : c[key].filter((k) => k !== it.key);
    } }), it.label)));
}

function discordSelect(c, env) {
  const dsel = h('select', {}, h('option', { value: '' }, env.meta.discord.length ? 'Pick a webhook…' : 'No Discord webhook connected'),
    env.meta.discord.map((d) => h('option', { value: d.id }, d.name)));
  dsel.value = c.discord_integration_id || '';
  dsel.addEventListener('change', () => { c.discord_integration_id = dsel.value ? Number(dsel.value) : null; });
  return field('Discord webhook', dsel);
}

function attachmentsField(c) {
  return field('Attachments', choice([['', 'Do not send'], ['pdf', 'Send PDFs'], ['images', 'Send images'], ['both', 'Send PDFs and images']],
    c.attachments || '', (v) => { c.attachments = v || null; }),
  'Lets the model read the email\'s PDF and image attachments (up to 5 files, 10 MB each, 20 MB total). Each page or image adds input tokens, so this can cost much more per email.');
}

function modelField(c, env) {
  const mdl = modelSelect(env.models.models, c.model, env.defaultLabel);
  mdl.addEventListener('change', () => { c.model = mdl.value || null; });
  return field('Model', mdl, env.models.error ? env.models.error : 'Models are listed live from the provider.');
}

function instructionsField(c, placeholder, hint, env) {
  const ins = bindIn(c, 'instructions', h('textarea', { placeholder }));
  ins.value = c.instructions || '';
  const help = h('button', { type: 'button', class: 'ghost small', disabled: !env.meta.has_anthropic,
    title: env.meta.has_anthropic ? 'Ask a model to write or rewrite these instructions' : 'Set up the Anthropic integration first',
    onclick: () => promptHelper(c, env, ins) }, icon(ICONS.wand), 'Prompt helper');
  return h('div', { class: 'field' }, h('div', { class: 'field-head' }, h('label', {}, 'Instructions'), help),
    ins, hint ? h('div', { class: 'hint' }, hint) : null);
}

const HELPER_SUGGESTIONS = {
  rewrite: ['Make it more structured while keeping every current requirement.', 'Make it shorter and clearer.', 'Fix anything unclear or contradictory.'],
  create: ['Write instructions for short, structured messages that get the point across.'],
  refine: ['Shorter.', 'Keep the structure but use fewer sections.'],
};

// Prompt helper: a model proposes new instructions for this step; the user
// compares current and new side by side, refines, and picks one.
function promptHelper(c, env, textarea) {
  const original = textarea.value;
  const st = { draft: null, requests: [], last: null };
  const stepLabel = (env.meta.step_types.find((t) => t.type === env.step.type) || {}).label || env.step.type;
  const req = h('textarea', { class: 'short', maxlength: 4000 });
  const reqLabel = h('label', {});
  const chips = h('div', { class: 'chips ask-suggest' });
  const sel = modelSelect(env.models.models, '', env.defaultLabel);
  const send = h('button', { class: 'primary', onclick: () => withBusy(send, ask) }, 'Send');
  req.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !send.disabled) { e.preventDefault(); send.click(); } });
  const compare = h('div', { class: 'ph-compare' });
  const asked = h('div', {});
  const foot = h('div', { class: 'btn-row end foot' });

  const count = (t, limit) => h('span', { class: `muted${limit && t.length > limit ? ' over' : ''}` }, `${fmtNum(t.length)} characters`);
  function column(kind, title, sub, text, extra) {
    return h('div', { class: `ph-col ph-${kind}` },
      h('div', { class: 'ph-col-head' }, h('span', { class: `chip ${kind === 'old' ? 'aqua' : 'lime'}` }, title), h('span', { class: 'small muted' }, sub)),
      h('pre', { class: 'response flush' }, text || '(empty)'), extra);
  }
  function draw(pending) {
    const empty = !original.trim();
    reqLabel.textContent = st.draft !== null ? 'Ask for changes to the NEW version' : empty ? 'Describe the instructions you want' : 'What should change?';
    req.placeholder = st.draft !== null ? 'e.g. Use bullet points for the action items.' : empty
      ? 'e.g. Create instructions for structured, concise messages that get the point across.'
      : 'e.g. Rewrite this so the result is more structured.';
    const sugg = HELPER_SUGGESTIONS[st.draft !== null ? 'refine' : empty ? 'create' : 'rewrite'];
    chips.replaceChildren(...sugg.map((t) => h('button', { type: 'button', class: 'chip', onclick: () => { req.value = t; req.focus(); } }, t)));
    asked.replaceChildren(...(st.requests.length ? [h('div', { class: 'small muted mt' }, 'Your requests so far'),
      h('ol', { class: 'ph-asked small' }, st.requests.map((r) => h('li', {}, r)))] : []));
    const newCol = pending
      ? h('div', { class: 'ph-col ph-new' }, h('div', { class: 'ph-col-head' }, h('span', { class: 'chip lime' }, 'NEW'), h('span', { class: 'small muted' }, 'proposed')),
        h('div', { class: 'ph-pending' }, h('span', { class: 'spin' }), ' Writing…'))
      : st.draft !== null ? column('new', 'NEW', 'proposed by ' + st.last.model, st.draft, h('div', {},
        h('div', { class: 'small' }, count(st.draft, st.last.limit)),
        st.last.too_long ? h('div', { class: 'error-box' }, `Longer than the step allows (${fmtNum(st.last.limit)} characters). Ask for a shorter version.`) : null,
        st.last.notes ? h('div', { class: 'small ph-notes' }, st.last.notes) : null,
        st.last.usage ? h('div', { class: 'small muted', title: exactUsd(st.last.usage.cost_nanousd) },
          `${fmtNum(st.last.usage.input_tokens)} in / ${fmtNum(st.last.usage.output_tokens)} out · ${fmtUsd(st.last.usage.cost_nanousd)}`) : null))
        : null;
    compare.classList.toggle('single', !newCol);
    compare.replaceChildren(column('old', 'CURRENT', 'in the step now', original, h('div', { class: 'small' }, count(original))), newCol);
    foot.replaceChildren(...(st.draft === null
      ? [h('button', { onclick: close }, 'Cancel')]
      : [h('button', { onclick: close }, 'Keep CURRENT'),
        h('button', { class: 'primary', disabled: st.last.too_long, onclick: () => {
          c.instructions = st.draft; textarea.value = st.draft; close();
          toast('NEW instructions put in the step. Save the task to keep them.', 'ok');
        } }, 'Use NEW')]));
  }
  async function ask() {
    const text = req.value.trim();
    if (!text) { toast('Write a request first.', 'err'); return; }
    draw(true);
    try {
      const res = await api('POST', '/api/tasks/prompt-help', {
        step_type: env.step.type, config: c, task_id: env.task.id || null, task_name: env.taskName(),
        steps: env.task.steps.map((s) => ({ type: s.type, name: s.name || null })), index: env.idx,
        original, draft: st.draft, earlier: st.requests, request: text, model: sel.value || null,
      });
      st.requests.push(text);
      st.draft = res.instructions;
      st.last = res;
      req.value = '';
    } catch (e) { toast(e.message, 'err'); }
    draw();
  }

  const box = h('div', { class: 'modal ph-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Prompt helper' },
    h('h3', {}, 'Prompt helper'),
    h('p', { class: 'lead' }, `${stepLabel} · step ${env.idx + 1}. Ask a model to write or rewrite this step's instructions. It knows what the step does and what xMender already handles, and is told to change only what you ask for. `,
      docsLink('ai/prompt-helper', 'How it works')),
    compare, asked,
    h('div', { class: 'field mt' }, reqLabel, req, chips),
    h('div', { class: 'btn-row mt' }, h('div', { class: 'grow' }, field('Model', sel, 'Billed like any other call; shows on the Usage page.')), send),
    foot);
  const back = h('div', { class: 'modal-backdrop' }, box);
  const esc = (e) => { if (e.key === 'Escape') close(); };
  function close() { back.remove(); document.removeEventListener('keydown', esc); }
  document.addEventListener('keydown', esc);
  document.body.append(back);
  draw();
  req.focus();
}

// Title choice of the agent actions: default, written by the model, or a template.
function titleModeFields(c, env, label, defaultHint) {
  const titleHints = {
    '': defaultHint,
    generate: 'The model also writes a short title about the email, in the same call.',
    template: '',
  };
  const titleHint = h('div', { class: 'hint' });
  const titleBox = h('div', {});
  const drawTitle = () => {
    const mode = c.title_mode || '';
    titleHint.textContent = titleHints[mode];
    titleBox.replaceChildren(...(mode === 'template'
      ? [field('Title template', templateInput(c, 'title', env, false, '{{email.subject}}')), templateHelp(env)]
      : []));
  };
  const titleField = h('div', { class: 'field' }, h('label', {}, label),
    choice([['', 'Default'], ['generate', 'Written by the model'], ['template', 'Template']],
      c.title_mode || '', (v) => { c.title_mode = v || null; drawTitle(); }),
    titleHint);
  drawTitle();
  return [titleField, titleBox];
}

const STEP_FORMS = {
  filter_builtin(c) {
    const kb = (v) => (v.trim() === '' ? null : Number(v));
    const details = h('div', { class: 'att-details' },
      h('div', { class: 'grid-2' },
        field('File types', bindIn(c, 'attachment_ext', h('input', { type: 'text', value: c.attachment_ext || '', placeholder: 'pdf, docx' }))),
        field('File name', bindIn(c, 'attachment_name', h('input', { type: 'text', value: c.attachment_name || '', placeholder: 'invoice*, receipt-*.pdf' })))),
      h('div', { class: 'grid-3' },
        field('Content type', bindIn(c, 'attachment_type', h('input', { type: 'text', value: c.attachment_type || '', placeholder: 'image/, application/pdf' }))),
        field('Min size (KB)', bindIn(c, 'attachment_min_kb', h('input', { type: 'number', min: 0, value: c.attachment_min_kb ?? '' }), kb)),
        field('Max size (KB)', bindIn(c, 'attachment_max_kb', h('input', { type: 'number', min: 0, value: c.attachment_max_kb ?? '' }), kb))),
      h('div', { class: 'hint' }, 'Optional. At least one attachment must match every detail you fill in. Several values: separate with ",".'));
    const att = h('select', {}, h('option', { value: '' }, 'Either'), h('option', { value: 'yes' }, 'Has attachment'), h('option', { value: 'no' }, 'No attachment'));
    att.value = c.has_attachment === true ? 'yes' : c.has_attachment === false ? 'no' : '';
    const syncAtt = () => details.classList.toggle('hidden', att.value === 'no');
    att.addEventListener('change', () => { c.has_attachment = att.value === 'yes' ? true : att.value === 'no' ? false : null; syncAtt(); });
    syncAtt();
    const hint = h('div', { class: 'hint gap' });
    const syncHint = () => {
      hint.textContent = c.regex
        ? 'Regex mode: each text field is one case-insensitive regular expression, searched anywhere in the field (use | for alternatives).'
        : 'Case-insensitive. From/To/Subject: any of several values separated by "," or " OR ". Words: all must appear; use "quotes" for phrases.';
    };
    syncHint();
    return [
      h('div', { class: 'grid-2' },
        field('From', bindIn(c, 'from', h('input', { type: 'text', value: c.from || '', placeholder: 'billing@, shop.com' }))),
        field('To', bindIn(c, 'to', h('input', { type: 'text', value: c.to || '' })))),
      field('Subject', bindIn(c, 'subject', h('input', { type: 'text', value: c.subject || '', placeholder: 'invoice OR receipt' }))),
      h('div', { class: 'grid-2' },
        field('Has the words', bindIn(c, 'has_words', h('input', { type: 'text', value: c.has_words || '', placeholder: 'order "shipped"' }))),
        field("Doesn't have", bindIn(c, 'not_words', h('input', { type: 'text', value: c.not_words || '' })))),
      h('label', { class: 'check mb' }, h('input', { type: 'checkbox', checked: !!c.regex, onchange: (e) => { c.regex = e.target.checked; syncHint(); } }),
        'Use regular expressions'),
      hint,
      field('Attachment', att),
      details,
    ];
  },
  filter_bulk(c, env) {
    return [
      checkList(env.meta.bulk_kinds, c, 'kinds'),
      h('div', { class: 'hint' }, 'Matches when any checked signal is in the email\'s headers. Invert it (Options) to keep only personal mail.'),
    ];
  },
  filter_gmail(c, env) {
    const cats = env.meta.gmail_categories.map((k) => ({ key: k, label: k[0].toUpperCase() + k.slice(1) }));
    return [
      field('Inbox category', checkList(cats, c, 'categories'), 'Gmail\'s inbox tabs. Leave all unchecked to ignore the category. If you turned tabs off in Gmail, all mail is Primary.'),
      field('Labels', bindIn(c, 'labels', h('input', { type: 'text', value: c.labels || '', placeholder: 'Bills, Work/Clients, starred, important' })),
        'Any one of these labels is enough. Use the label name as Gmail shows it; system labels work too (important, starred). Labels set by your Gmail filters count.'),
    ];
  },
  filter_time(c) {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    if (!Array.isArray(c.days)) c.days = [];
    const dayRow = h('div', { class: 'chips day-chips' }, days.map((d, i) => {
      const b = h('button', { type: 'button', class: 'chip' + (c.days.includes(i) ? ' aqua' : ''), 'aria-pressed': String(c.days.includes(i)), onclick: () => {
        c.days = c.days.includes(i) ? c.days.filter((x) => x !== i) : [...c.days, i].sort();
        b.classList.toggle('aqua', c.days.includes(i));
        b.setAttribute('aria-pressed', String(c.days.includes(i)));
      } }, d);
      return b;
    }));
    const zone = zoneSelect(c.timezone, `My time zone (${S.me.timezone || browserZone()})`);
    zone.addEventListener('change', () => { c.timezone = zone.value; });
    return [
      field('Days', dayRow),
      h('div', { class: 'grid-3' },
        field('From', bindIn(c, 'start', h('input', { type: 'time', value: c.start || '00:00' }))),
        field('Until', bindIn(c, 'end', h('input', { type: 'time', value: c.end || '00:00' }))),
        field('Time zone', zone)),
      h('div', { class: 'hint' }, 'Matches mail processed inside the window. Same start and end means the whole day; an end before the start runs past midnight. Invert it (Options) for "outside these hours".'),
    ];
  },
  filter_sender(c) {
    const num = (v) => (v.trim() === '' ? null : Number(v));
    const freq = h('div', { class: 'grid-2' },
      field('At least this many earlier emails', bindIn(c, 'count', h('input', { type: 'number', min: 1, max: 1000, value: c.count ?? 3 }), num)),
      field('Within the last (days)', bindIn(c, 'days', h('input', { type: 'number', min: 1, max: 3650, value: c.days ?? '', placeholder: 'any time' }), num)));
    const sync = () => freq.classList.toggle('hidden', c.mode !== 'frequent');
    const mode = choice([['first_time', 'First email from this sender'], ['seen_before', 'Sender has written before'],
      ['frequent', 'Sender writes often']], c.mode || 'first_time', (v) => { c.mode = v; sync(); });
    sync();
    return [
      field('Match when', mode),
      freq,
      h('div', { class: 'hint' }, 'Compares the From address with mail xMender has already processed for this inbox, so history starts when the inbox was connected. Invert "writes often" to rate-limit a noisy sender.'),
    ];
  },
  filter_phishing(c, env) {
    const brands = bindIn(c, 'brands', h('textarea', { class: 'short', placeholder: 'PayPal = paypal.com\nMy Bank = mybank.se, mybank.com' }));
    brands.value = c.brands || '';
    return [
      field('Warning signs', checkList(env.meta.phishing_kinds, c, 'kinds')),
      h('div', { class: 'grid-2' },
        field('Signs needed', bindIn(c, 'min_signals', h('input', { type: 'number', min: 1, max: 5, value: c.min_signals ?? 1 }), Number),
          'How many of the checked signs must be present to match.'),
        h('div', {})),
      field('Protected names', brands, 'One per line: a name scammers imitate, and the domains it really sends from. Used by the "protected name" sign; checks the sender name and subject.'),
      h('div', { class: 'hint' }, 'Authentication results come only from Gmail\'s own header, which senders cannot fake. Free email alone is common for real people, so combine it with other signs.'),
    ];
  },
  filter_agent(c, env) {
    return [
      instructionsField(c, 'Describe which emails should pass. e.g. "Emails from a real person asking me something that needs a reply."',
        'The model sees the email and these instructions; the email passes only if its reply ends with FILTER MATCH.', env),
      attachmentsField(c),
      modelField(c, env),
    ];
  },
  classify_agent(c, env) {
    if (!Array.isArray(c.labels)) c.labels = [];
    const list = h('div', { class: 'field-rows' });
    const draw = () => list.replaceChildren(
      h('div', { class: 'label-row head' }, h('span', {}, 'Category'), h('span', {}, 'What belongs here'), h('span', {})),
      ...c.labels.map((lb, i) => h('div', { class: 'label-row' },
        h('input', { type: 'text', value: lb.name || '', maxlength: 60, placeholder: 'invoice', 'aria-label': 'Category',
          oninput: (e) => { lb.name = e.target.value; }, onchange: env.redraw }),
        h('input', { type: 'text', value: lb.description || '', maxlength: 300, placeholder: 'Bills and payment requests', 'aria-label': 'Description',
          oninput: (e) => { lb.description = e.target.value; } }),
        h('button', { type: 'button', class: 'ghost small', title: 'Remove category', 'aria-label': 'Remove category',
          onclick: () => { c.labels.splice(i, 1); draw(); } }, '✕'))),
      h('div', { class: 'label-row' }, h('input', { type: 'text', value: 'other', disabled: true }),
        h('input', { type: 'text', value: 'Added automatically: nothing else fits', disabled: true }), h('span', {})));
    draw();
    return [
      field('Categories', h('div', {}, list,
        h('button', { type: 'button', class: 'small', onclick: () => { c.labels.push({ name: '', description: '' }); draw(); } }, '+ Add category')),
        'The result is {{name.label}} and {{name.reason}}. Route mail with "Run this step: only if <name> label equals …" on later steps.'),
      instructionsField(c, 'Optional. e.g. "Receipts for things I already paid are not invoices."', 'Optional extra guidance for the model.', env),
      attachmentsField(c),
      modelField(c, env),
    ];
  },
  extract_agent(c, env) {
    if (!Array.isArray(c.fields)) c.fields = [];
    const types = [['string', 'Text'], ['number', 'Number'], ['integer', 'Whole number'], ['boolean', 'Yes / no'], ['date', 'Date']];
    const list = h('div', { class: 'field-rows' });
    const draw = () => list.replaceChildren(
      h('div', { class: 'field-row head' }, h('span', {}, 'Key'), h('span', {}, 'Type'), h('span', {}, 'What it is'), h('span', {}, 'Required'), h('span', {})),
      ...c.fields.map((f, i) => h('div', { class: 'field-row' },
        h('input', { type: 'text', value: f.name || '', maxlength: 32, placeholder: 'amount', 'aria-label': 'Key', spellcheck: 'false',
          oninput: (e) => { f.name = e.target.value; }, onchange: env.redraw }),
        choice(types, f.type || 'string', (v) => { f.type = v; }),
        h('input', { type: 'text', value: f.description || '', maxlength: 300, placeholder: 'Total amount to pay', 'aria-label': 'Description',
          oninput: (e) => { f.description = e.target.value; } }),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!f.required, 'aria-label': 'Required',
          onchange: (e) => { f.required = e.target.checked; } })),
        h('button', { type: 'button', class: 'ghost small', title: 'Remove field', 'aria-label': 'Remove field',
          onclick: () => { c.fields.splice(i, 1); draw(); } }, '✕'))));
    draw();
    return [
      field('Fields', h('div', {}, list,
        h('button', { type: 'button', class: 'small', onclick: () => { c.fields.push({ name: '', type: 'string', description: '', required: false }); draw(); } }, '+ Add field')),
        'Later steps use them as {{name.key}}. Missing values are empty; a missing required value fails the step.'),
      instructionsField(c, 'Optional. e.g. "Amounts are in SEK. The due date may be written as a weekday."', 'Optional extra guidance for the model.', env),
      attachmentsField(c),
      modelField(c, env),
    ];
  },
  http_post(c, env) {
    const hsel = h('select', {}, h('option', { value: '' }, env.meta.http.length ? 'Pick a webhook…' : 'No HTTP webhook set up'),
      env.meta.http.map((x) => h('option', { value: x.id }, x.name)));
    hsel.value = c.http_integration_id || '';
    hsel.addEventListener('change', () => { c.http_integration_id = hsel.value ? Number(hsel.value) : null; });
    const hint = h('div', { class: 'hint gap' });
    const sync = () => {
      hint.textContent = c.mode === 'text'
        ? 'Sent as text/plain with placeholders filled in.'
        : 'Must be valid JSON. Put placeholders inside quotes; they are escaped safely. A value that is only one placeholder, like "{{extract.amount}}", keeps its type (number, true/false, null).';
    };
    sync();
    return [
      h('div', { class: 'grid-2' },
        field('HTTP webhook', hsel, env.meta.http.length ? null : 'Add one under Integrations first.'),
        field('Body format', choice([['json', 'JSON'], ['text', 'Plain text']], c.mode || 'json', (v) => { c.mode = v; sync(); }))),
      field('Body', templateInput(c, 'body', env, true)),
      hint,
      templateHelp(env),
    ];
  },
  template_post(c, env) {
    return [
      discordSelect(c, env),
      field('Title', templateInput(c, 'title', env, false, 'xMender Notification')),
      field('Message', templateInput(c, 'body', env, true), 'Discord markdown works. Nobody is ever pinged.'),
      field('Footer', templateInput(c, 'footer', env, false, 'optional')),
      templateHelp(env),
    ];
  },
  webhook_agent(c, env) {
    return [
      discordSelect(c, env),
      instructionsField(c, 'Describe the notification. e.g. "Summarise in 2 bullet points and list any due dates."',
        'The model\'s reply is posted as an aqua embed.', env),
      ...titleModeFields(c, env, 'Embed title', 'Every embed is titled "xMender Notification".'),
      attachmentsField(c),
      modelField(c, env),
    ];
  },
  dashboard_post(c, env) {
    return [
      field('Title', templateInput(c, 'title', env, false, 'optional')),
      field('Message', templateInput(c, 'body', env, true), 'Shown under Posts on the Dashboard. Discord markdown works.'),
      templateHelp(env),
    ];
  },
  dashboard_agent(c, env) {
    return [
      instructionsField(c, 'Describe the post. e.g. "Summarise in 2 bullet points and list any due dates."',
        'The model\'s reply is shown under Posts on the Dashboard. Instructions written for Webhook (Agent) work here too.', env),
      ...titleModeFields(c, env, 'Post title', 'Posts have no title of their own; the email\'s subject is shown above them.'),
      attachmentsField(c),
      modelField(c, env),
    ];
  },
};

// "Run this step" condition on an earlier named step's output.
function whenField(step, idx, env) {
  const prior = [...env.inherited, ...env.task.steps.slice(0, idx).filter((s) => s.name)];
  const box = h('div', { class: 'when-row' });
  const stepSel = h('select', {}, h('option', { value: '' }, 'Always'),
    prior.map((s) => h('option', { value: s.name }, s.fromTask ? `Only if ${s.name} (from ${s.fromTask})…` : `Only if ${s.name}…`)));
  stepSel.value = step.when && prior.some((s) => s.name === step.when.step) ? step.when.step : '';

  function draw() {
    const ref = prior.find((s) => s.name === stepSel.value);
    if (!ref) {
      step.when = null;
      box.replaceChildren(stepSel);
      return;
    }
    const cur = step.when && step.when.step === ref.name ? step.when : {};
    const outs = stepOutputs(ref, env);
    const fieldSel = h('select', {}, outs.map((o) => h('option', { value: o }, o === 'matched' ? 'match result' : o)));
    fieldSel.value = cur.op === 'matched' || cur.op === 'not_matched' ? 'matched' : (outs.includes(cur.field) ? cur.field : outs[0] || '');
    const opSel = h('select', {});
    const val = h('input', { type: 'text', value: Array.isArray(cur.value) ? cur.value.join(', ') : (cur.value || '') });
    const extra = [];
    if (ref.type === 'classify_agent') {
      const opts = [...(ref.config.labels || []).map((lb) => (lb.name || '').trim()).filter(Boolean), 'other'];
      const dl = h('datalist', { id: `labels-${idx}` }, opts.map((o) => h('option', { value: o })));
      val.setAttribute('list', dl.id);
      extra.push(dl);
    }

    function sync() {
      const op = opSel.value;
      const needsValue = VALUE_OPS.includes(op);
      val.classList.toggle('hidden', !needsValue);
      val.placeholder = op === 'in' || op === 'not_in' ? 'a, b, c' : 'value';
      step.when = { step: ref.name, op };
      if (fieldSel.value !== 'matched') step.when.field = fieldSel.value;
      if (needsValue) step.when.value = val.value;
    }
    function drawOps() {
      const ops = fieldSel.value === 'matched' ? [['matched', 'matched'], ['not_matched', 'did not match']] : COND_OPS;
      opSel.replaceChildren(...ops.map(([v, l]) => h('option', { value: v }, l)));
      opSel.value = ops.some(([v]) => v === cur.op) ? cur.op : ops[0][0];
      sync();
    }
    fieldSel.addEventListener('change', drawOps);
    opSel.addEventListener('change', sync);
    val.addEventListener('input', sync);
    box.replaceChildren(stepSel, fieldSel, opSel, val, ...extra);
    drawOps();
  }
  stepSel.addEventListener('change', draw);
  draw();
  return field('Run this step', box, h('span', {}, prior.length ? null : 'Name an earlier step to run this one only in some cases. ',
    docsLink('step-options/run-this-step', 'How conditions work')));
}

function stepOptions(step, idx, env) {
  const isFilter = env.groupOf[step.type] === 'filter';
  let before = step.name || '';
  const name = h('input', { type: 'text', value: step.name || '', maxlength: 32, placeholder: 'e.g. invoice', spellcheck: 'false' });
  name.addEventListener('input', () => { step.name = name.value.trim().toLowerCase(); });
  name.addEventListener('change', () => {
    // Keep later conditions pointing at this step after a rename.
    if (before && step.name && before !== step.name) {
      const ref = new RegExp(`\\{\\{(\\s*)${before}\\.`, 'g');
      for (const s of env.task.steps.slice(idx + 1)) {
        if (s.when && s.when.step === before) s.when.step = step.name;
        for (const [k, v] of Object.entries(s.config || {})) {
          if (typeof v === 'string') s.config[k] = v.replace(ref, `{{$1${step.name}.`);
        }
      }
    }
    before = step.name;
    env.redraw();
  });
  const rows = [
    h('div', { class: 'grid-2' },
      field('Name', name, 'Later steps can use this step\'s result by its name.'),
      field('If this step fails', choice([['stop', 'Stop the task'], ['continue', 'Continue with the next step']],
        step.on_error || 'stop', (v) => { step.on_error = v; }))),
  ];
  if (isFilter) {
    rows.push(h('div', { class: 'grid-2' },
      field("If it doesn't match", choice([['stop', 'Stop the task'], ['continue', 'Continue (later steps can check the result)']],
        step.on_no_match || 'stop', (v) => { step.on_no_match = v; })),
      field('Invert', h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: !!step.negate, onchange: (e) => { step.negate = e.target.checked; } }),
        'Pass when the filter does not match'))));
  }
  rows.push(whenField(step, idx, env));

  const bits = [step.when && step.when.step ? `if ${step.when.step}` : null, step.negate ? 'inverted' : null,
    step.on_no_match === 'continue' ? 'continues on no match' : null, step.on_error === 'continue' ? 'continues on error' : null].filter(Boolean);
  const det = h('details', { class: 'step-opts' },
    h('summary', {}, 'Options', bits.length ? h('span', { class: 'muted' }, ' · ' + bits.join(' · ')) : null), rows);
  if (env.open.has(step)) det.open = true;
  det.addEventListener('toggle', () => { if (det.open) env.open.add(step); else env.open.delete(step); });
  return det;
}

async function viewTaskEditor(main, id) {
  let meta, task, allTasks, models = { models: [] };
  try {
    meta = await api('GET', '/api/tasks/meta');
    allTasks = (await api('GET', '/api/tasks')).tasks;
    if (id !== 'new') {
      task = allTasks.find((t) => String(t.id) === id);
      if (!task) throw new Error('Task not found.');
    }
    if (meta.has_anthropic) models = await getModels();
  } catch (e) { toast(e.message, 'err'); location.hash = '#/tasks'; return; }

  // "#/tasks/new?after=ID" starts a task chained after ID.
  const after = allTasks.find((t) => String(t.id) === new URLSearchParams(location.hash.split('?')[1] || '').get('after'));
  task = task ? structuredClone(task) : {
    name: '', enabled: true, steps: [],
    gmail_integration_id: after ? after.gmail_integration_id : meta.gmail[0] && meta.gmail[0].id,
    depends_on: after ? { task_id: after.id, status: ['completed'] } : null,
  };
  // Step names as loaded, so a save can tell chained tasks about renames.
  const origName = new WeakMap(task.steps.filter((s) => s.name).map((s) => [s, s.name]));
  const label = Object.fromEntries(meta.step_types.map((s) => [s.type, s.label]));
  const env = {
    meta, models, task,
    groupOf: Object.fromEntries(meta.step_types.map((s) => [s.type, s.group])),
    defaultLabel: meta.default_model ? `Default (${meta.default_model})` : 'Default (none set in Settings)',
    open: new WeakSet(),
    inherited: [],
    redraw: () => drawSteps(),
  };

  const name = h('input', { type: 'text', value: task.name, maxlength: 128, placeholder: 'e.g. Invoices to Discord' });
  env.taskName = () => name.value;
  const inbox = h('select', {}, meta.gmail.map((g) => h('option', { value: g.id }, `${g.name} · ${g.email}`)));
  inbox.value = task.gmail_integration_id || '';
  const enabled = h('input', { type: 'checkbox', checked: task.enabled });
  const stepsBox = h('div', {});

  // Chain: run after another task of the same inbox.
  const blocked = task.id ? chainDescendants(allTasks, task.id) : new Set();
  const parentSel = h('select', {});
  const statusBox = h('div', {});
  const chainHint = h('div', { class: 'hint' });
  function drawChain() {
    const opts = allTasks.filter((t) => !blocked.has(t.id) && t.gmail_integration_id === Number(inbox.value));
    parentSel.replaceChildren(h('option', { value: '' }, 'No, runs on its own'),
      ...opts.map((t) => h('option', { value: t.id }, t.name + (t.enabled ? '' : ' (paused)'))));
    if (task.depends_on && !opts.some((t) => t.id === task.depends_on.task_id)) task.depends_on = null;
    parentSel.value = task.depends_on ? task.depends_on.task_id : '';
    statusBox.replaceChildren(...(task.depends_on ? [field('Only when it', checkList(meta.chain_statuses, task.depends_on, 'status'),
      '“Did not run” covers a paused task, or one whose own run-after condition was not met.')] : []));
    env.inherited = task.depends_on ? chainSteps(allTasks, task.depends_on.task_id) : [];
    chainHint.textContent = !opts.length ? 'No other task uses this inbox yet.'
      : task.depends_on ? (env.inherited.length ? `Steps can use the named steps of the earlier task: ${env.inherited.map((s) => s.name).join(', ')}.` : 'Name steps in the earlier task to use their results here.')
        : 'Run this task only after another task of the same inbox, depending on how it ended.';
  }
  parentSel.addEventListener('change', () => {
    task.depends_on = parentSel.value ? { task_id: Number(parentSel.value), status: (task.depends_on && task.depends_on.status) || ['completed'] } : null;
    drawChain();
    drawSteps();
  });
  inbox.addEventListener('change', () => { drawChain(); drawSteps(); });
  drawChain();
  const chainSec = h('div', {}, field('Run after another task', parentSel), chainHint,
    h('div', { class: 'hint' }, docsLink('chains', 'How task chains work')));
  const err = h('p', { class: 'error-box hidden' });

  function stepForm(step, idx) {
    const form = STEP_FORMS[step.type];
    const body = form ? form(step.config, { ...env, idx, step }) : h('div', { class: 'muted small' }, 'Unknown step type.');
    const move = (d) => () => { const j = idx + d; [task.steps[idx], task.steps[j]] = [task.steps[j], task.steps[idx]]; drawSteps(); };
    return h('div', { class: 'step', dataset: { type: step.type, group: env.groupOf[step.type] || '' } },
      h('div', { class: 'step-head' },
        h('div', { class: 'title' }, h('span', { class: 'n' }, `#${idx + 1}`), label[step.type] || step.type,
          step.name ? h('span', { class: 'chip step-name' }, step.name) : null),
        h('div', { class: 'btn-row' },
          h('button', { class: 'ghost small', title: `Help: ${label[step.type] || step.type}`, 'aria-label': 'Help for this step', onclick: () => openDocs('steps/' + step.type) }, '?'),
          h('button', { class: 'ghost small', title: 'Move up', 'aria-label': 'Move up', disabled: idx === 0, onclick: move(-1) }, '↑'),
          h('button', { class: 'ghost small', title: 'Move down', 'aria-label': 'Move down', disabled: idx === task.steps.length - 1, onclick: move(1) }, '↓'),
          h('button', { class: 'ghost small', title: 'Remove', 'aria-label': 'Remove step', onclick: () => { task.steps.splice(idx, 1); drawSteps(); } }, '✕'))),
      h('div', {}, body),
      stepOptions(step, idx, env));
  }

  function drawSteps() {
    stepsBox.replaceChildren(...(task.steps.length ? task.steps.flatMap((s, i) => [
      i ? h('div', { class: 'step-arrow' }, '↓ then') : null, stepForm(s, i)]).filter(Boolean)
      : [h('div', { class: 'empty' }, 'No steps yet. Add a filter, then an action.')]));
  }
  drawSteps();

  function uniqueName(type) {
    const base = STEP_NAME_BASE[type] || type;
    let n = 1;
    const taken = (nm) => task.steps.some((s) => s.name === nm) || env.inherited.some((s) => s.name === nm);
    while (taken(n === 1 ? base : base + n)) n++;
    return n === 1 ? base : base + n;
  }

  const groups = [];
  for (const s of meta.step_types) {
    let g = groups.find((x) => x.group === s.group);
    if (!g) groups.push(g = { group: s.group, label: s.group_label, items: [] });
    g.items.push(s);
  }
  const addSel = h('select', {}, groups.map((g) => h('optgroup', { label: g.label },
    g.items.map((s) => h('option', { value: s.type }, s.label)))));
  const saveBtn = h('button', { class: 'primary', onclick: () => withBusy(saveBtn, async () => {
    err.classList.add('hidden');
    const renames = {};
    for (const s of task.steps) if (origName.has(s) && s.name && origName.get(s) !== s.name) renames[origName.get(s)] = s.name;
    const body = { name: name.value, gmail_integration_id: Number(inbox.value), enabled: enabled.checked, steps: task.steps, depends_on: task.depends_on, renames };
    try {
      let r;
      if (id === 'new') r = await api('POST', '/api/tasks', body);
      else {
        try { r = await api('PUT', `/api/tasks/${id}`, body); } catch (e) {
          if (e.status !== 409 || !e.data || !e.data.broken) throw e;
          const ok = await confirmDialog('Chained tasks would break',
            h('div', {}, 'These tasks run after this one and would stop working:',
              h('ul', { class: 'broken-list' }, e.data.broken.map((b) => h('li', {}, h('strong', {}, b.name), ': ', b.error))),
              'Save anyway to pause them until they are fixed, or cancel and keep editing.'),
            'Save and pause them', true);
          if (!ok) return;
          r = await api('PUT', `/api/tasks/${id}`, { ...body, force: true });
        }
      }
      const ch = r.chain || {};
      const notes = [ch.updated && ch.updated.length ? `updated ${ch.updated.join(', ')}` : null,
        ch.paused && ch.paused.length ? `paused ${ch.paused.join(', ')}` : null,
        ch.fixed && ch.fixed.length ? `resumed ${ch.fixed.join(', ')}` : null].filter(Boolean);
      toast(notes.length ? `Task saved; ${notes.join('; ')}.` : 'Task saved.', ch.paused && ch.paused.length ? 'err' : 'ok');
      location.hash = '#/tasks';
    } catch (e) { err.textContent = e.message; err.classList.remove('hidden'); window.scrollTo(0, 0); main.scrollTop = 0; }
  }) }, 'Save task');

  page(main, id === 'new' ? 'New task' : 'Edit task', null,
    [h('button', { onclick: () => { location.hash = '#/tasks'; } }, 'Cancel'), saveBtn],
    err,
    task.broken ? h('div', { class: 'callout' }, 'This task is paused because an earlier task in its chain changed: ', task.broken, ' Fix it and save to resume.') : null,
    !meta.has_anthropic ? h('div', { class: 'callout' }, 'Agent steps need the Anthropic integration. ', can('integrations') ? h('a', { href: '#/integrations' }, 'Connect it') : null) : null,
    h('div', { class: 'card' },
      h('div', { class: 'grid-2' }, field('Name', name), field('Inbox', inbox)),
      h('div', { class: 'grid-2' }, chainSec, statusBox),
      h('label', { class: 'check' }, enabled, 'Enabled')),
    h('h2', {}, h('span', { class: 'dot' }), 'Steps'),
    stepsBox,
    h('div', { class: 'add-step' }, addSel, h('button', { onclick: () => {
      task.steps.push({ type: addSel.value, name: uniqueName(addSel.value), config: STEP_DEFAULTS[addSel.value]() });
      drawSteps();
    } }, '+ Add step')));
}

// ── Settings ────────────────────────────────────────────────────────────────

async function viewSettings(main) {
  const modelBox = h('div', {});
  const cur = h('input', { type: 'password', autocomplete: 'current-password' });
  const pw = h('input', { type: 'password', autocomplete: 'new-password' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const pwBtn = h('button', { class: 'primary', onclick: () => withBusy(pwBtn, async () => {
    if (pw.value !== pw2.value) { toast('Passwords do not match.', 'err'); return; }
    try {
      await api('POST', '/api/auth/password', { current_password: cur.value, new_password: pw.value });
      cur.value = pw.value = pw2.value = '';
      toast('Password changed. Other sessions were signed out.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  }) }, 'Change password');

  const tz = zoneSelect(S.me.timezone || browserZone());
  const tzBtn = h('button', { class: 'primary', onclick: () => withBusy(tzBtn, async () => {
    try {
      const r = await api('PUT', '/api/me/settings', { timezone: tz.value });
      S.me = r.user;
      toast('Time zone saved.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  }) }, 'Save time zone');
  page(main, 'Settings', `Signed in as ${S.me.username}.`, null,
    h('h2', {}, h('span', { class: 'dot pink' }), 'Default model'),
    h('div', { class: 'card' }, modelBox),
    h('h2', {}, h('span', { class: 'dot' }), 'Time zone'),
    h('div', { class: 'card' },
      field('Your time zone', tz, `Used by time-window filters unless a step sets its own. Your browser reports ${browserZone()}.`),
      tzBtn),
    h('h2', {}, h('span', { class: 'dot lime' }), 'Profile'),
    profileCard(),
    h('h2', {}, h('span', { class: 'dot' }), 'Password'),
    h('div', { class: 'card' }, field('Current password', cur), h('div', { class: 'grid-2' }, field('New password', pw, 'At least 10 characters.'), field('Repeat', pw2)), pwBtn));

  async function drawModels(refresh) {
    modelBox.replaceChildren(h('div', { class: 'muted small' }, 'Loading models…'));
    let m;
    try { m = await getModels(refresh); } catch (e) { modelBox.replaceChildren(h('p', { class: 'error-box' }, e.message)); return; }
    if (!m.models.length) {
      modelBox.replaceChildren(h('p', { class: 'small muted' }, m.error || 'No models available.'));
      return;
    }
    const sel = modelSelect(m.models, S.me.default_model, '(none)');
    const save = h('button', { class: 'primary', onclick: () => withBusy(save, async () => {
      try {
        const r = await api('PUT', '/api/me/settings', { default_model: sel.value || null });
        S.me = r.user; modelCache = null;
        toast('Default model saved.', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    }) }, 'Save');
    modelBox.replaceChildren(
      field('Model used by agent steps that do not pick their own', sel, 'List comes live from Anthropic.'),
      h('div', { class: 'btn-row' }, save, h('button', { class: 'ghost', onclick: () => drawModels(true) }, icon(ICONS.refresh), 'Reload list')));
  }
  drawModels(false);
}

// Personal details agent steps get for good measure (Settings → Profile).
function profileCard() {
  const box = h('div', { class: 'card' }, h('div', { class: 'muted small' }, 'Loading profile…'));
  api('GET', '/api/me/profile')
    .then((r) => drawProfile(box, r.profile, r.countries))
    .catch((e) => box.replaceChildren(h('p', { class: 'error-box' }, e.message)));
  return box;
}

function countrySelect(countries, value, withDial, onchange) {
  const sel = h('select', { onchange: (e) => onchange(e.target.value) },
    h('option', { value: '' }, '(none)'),
    countries.map((c) => h('option', { value: c.code }, withDial ? `${c.name} (+${c.dial})` : c.name)));
  sel.value = value || '';
  return sel;
}

function drawProfile(box, saved, countries) {
  const p = JSON.parse(JSON.stringify(saved));
  const byCode = Object.fromEntries(countries.map((c) => [c.code, c]));
  if (!p.phone.country && !p.phone.input) {
    const region = (navigator.language || '').split('-')[1];
    if (region && byCode[region.toUpperCase()]) p.phone.country = region.toUpperCase();
  }
  const text = (obj, key, attrs) => h('input', { type: 'text', value: obj[key] || '', ...attrs,
    oninput: (e) => { obj[key] = e.target.value; } });

  const names = h('div', { class: 'field-rows' });
  const drawNames = (focus) => {
    names.replaceChildren(
      p.first_names.length ? h('div', { class: 'name-row head' }, h('span', {}, 'Primary'), h('span', {}, 'First name'), h('span', {}, ''), h('span', {}), h('span', {})) : null,
      ...p.first_names.map((n, i) => h('div', { class: 'name-row' },
        h('label', { class: 'check', title: 'Primary: the name you go by' },
          h('input', { type: 'radio', name: 'profile-primary', checked: n.primary, 'aria-label': 'Primary name',
            onchange: () => { p.first_names.forEach((x) => { x.primary = x === n; }); n.hidden = false; drawNames(); } })),
        h('input', { type: 'text', value: n.name, maxlength: 64, placeholder: i ? 'Ralf' : 'John', 'aria-label': 'First name',
          oninput: (e) => { n.name = e.target.value; } }),
        h('label', { class: 'check', title: n.primary ? 'Your primary name cannot be hidden.' : 'Used only to recognise you; never posted, sent or stored by a task.' },
          h('input', { type: 'checkbox', checked: n.hidden, disabled: n.primary, onchange: (e) => { n.hidden = e.target.checked; } }), 'Hidden'),
        i ? h('button', { type: 'button', class: 'ghost small', title: 'Move up', 'aria-label': 'Move up',
          onclick: () => { p.first_names.splice(i - 1, 0, ...p.first_names.splice(i, 1)); drawNames(); } }, '↑') : h('span', {}),
        h('button', { type: 'button', class: 'ghost small', title: 'Remove name', 'aria-label': 'Remove name',
          onclick: () => {
            p.first_names.splice(i, 1);
            if (n.primary && p.first_names.length) { p.first_names[0].primary = true; p.first_names[0].hidden = false; }
            drawNames();
          } }, '✕'))));
    if (focus) { const all = names.querySelectorAll('input[type=text]'); if (all.length) all[all.length - 1].focus(); }
  };
  drawNames();
  const addName = h('button', { type: 'button', class: 'small', onclick: () => {
    if (p.first_names.length >= 10) { toast('At most 10 first names.', 'err'); return; }
    p.first_names.push({ name: '', primary: !p.first_names.length, hidden: false });
    drawNames(true);
  } }, '+ Add first name');

  const agentsSee = p.phone.number ? (() => {
    const c = byCode[p.phone.country];
    const n = p.phone.number;
    return c && n.startsWith('+' + c.dial) ? `+${c.dial} ${n.slice(c.dial.length + 1)}` : n;
  })() : null;

  const save = h('button', { class: 'primary', onclick: () => withBusy(save, async () => {
    try {
      const r = await api('PUT', '/api/me/profile', p);
      drawProfile(box, r.profile, countries);
      toast('Profile saved.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  }) }, 'Save profile');
  const clear = h('button', { class: 'danger', onclick: async () => {
    if (!await confirmDialog('Clear profile?', 'All details on this card are deleted, and agent steps stop getting them.', 'Clear', true)) return;
    try {
      const r = await api('PUT', '/api/me/profile', {});
      drawProfile(box, r.profile, countries);
      toast('Profile cleared.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  } }, 'Clear');

  box.replaceChildren(
    h('p', { class: 'small muted gap' }, 'Optional. Agent steps get these details for good measure, for example to tell whether an email is really meant for you; they are told none of it is required. Fill in only what you are happy to send to Anthropic with every AI step. ',
      docsLink('account/profile', 'How the profile is used')),
    field('First names', h('div', {}, names, addName),
      'In registered order. Primary is the name you go by. Hidden names are used only to recognise you: a task never posts, sends or stores them, even when the email contains them.'),
    h('div', { class: 'grid-2' },
      field('Last name', text(p, 'last_name', { maxlength: 128, placeholder: 'Doe', autocomplete: 'family-name' })),
      field('Birthday', text(p, 'birthday', { maxlength: 10, placeholder: 'YYYY-MM-DD', autocomplete: 'bday' }))),
    field('Phone number', h('div', { class: 'grid-phone' },
      countrySelect(countries, p.phone.country, true, (v) => { p.phone.country = v; }),
      text(p.phone, 'input', { maxlength: 40, placeholder: '070-123 45 67', inputmode: 'tel', autocomplete: 'tel', 'aria-label': 'Phone number' })),
      agentsSee ? `Agents get ${agentsSee}.` : 'The country sets the code. Type the number with or without it: 070-123 45 67 or +46 70 123 45 67.'),
    h('label', {}, 'Shipping address'),
    h('div', { class: 'grid-2' },
      field('Address line 1', text(p.address, 'line1', { maxlength: 200, autocomplete: 'address-line1' })),
      field('Address line 2', text(p.address, 'line2', { maxlength: 200, autocomplete: 'address-line2' }))),
    h('div', { class: 'grid-2' },
      field('Postal code', text(p.address, 'postal_code', { maxlength: 200, autocomplete: 'postal-code' })),
      field('City', text(p.address, 'city', { maxlength: 200, autocomplete: 'address-level2' }))),
    h('div', { class: 'grid-2' },
      field('State or region', text(p.address, 'region', { maxlength: 200, autocomplete: 'address-level1' })),
      field('Country', countrySelect(countries, p.address.country, false, (v) => { p.address.country = v; }))),
    field('Nicknames', h('textarea', { class: 'short', maxlength: 1000, placeholder: 'Johnny, JD',
      value: p.nicknames || '', oninput: (e) => { p.nicknames = e.target.value; } }),
    'Other names people use for you, in your own words.'),
    h('div', { class: 'btn-row' }, save, clear));
}

// ── Usage ───────────────────────────────────────────────────────────────────

function viewUsage(main) {
  const usageBox = h('div', {});
  page(main, 'Usage', 'Anthropic API tokens and cost.', null, usageBox);
  drawUsage(usageBox);
}

const USAGE_PERIODS = [['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['month', 'This month'], ['all', 'All time']];
const usageView = { period: '30d', scope: 'me' };

async function drawUsage(box) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const periods = h('div', { class: 'btn-row' }, USAGE_PERIODS.map(([k, label]) => h('button', {
    class: 'chip' + (usageView.period === k ? ' aqua' : ''),
    onclick: () => { usageView.period = k; drawUsage(box); },
  }, label)));
  const scope = S.me.is_admin ? switchEl(usageView.scope === 'all', (on) => { usageView.scope = on ? 'all' : 'me'; drawUsage(box); }, 'All users') : null;
  const body = h('div', { class: 'muted small mt' }, 'Loading usage…');
  box.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'card-head' }, periods, scope), body));

  let u;
  try { u = await api('GET', `/api/usage?period=${usageView.period}&scope=${usageView.scope}&tz=${encodeURIComponent(tz)}`); }
  catch (e) { body.replaceChildren(h('p', { class: 'error-box mb0' }, e.message)); return; }

  const t = u.total;
  const cacheTokens = t.cache_read_tokens + t.cache_write_5m_tokens + t.cache_write_1h_tokens;
  const stat = (label, value, sub, title) => h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, label),
    h('div', { class: 'stat-value', title: title || null }, value), sub ? h('div', { class: 'stat-sub' }, sub) : null);
  const tiles = h('div', { class: 'stats' },
    stat('Cost', fmtUsd(t.cost_nanousd), t.unpriced ? `+ ${t.unpriced} call${t.unpriced > 1 ? 's' : ''} without a known price` : 'USD, estimated', exactUsd(t.cost_nanousd)),
    stat('Calls', fmtNum(t.requests), 'model attempts'),
    stat('Input tokens', fmtNum(t.input_tokens + cacheTokens), cacheTokens ? `${fmtNum(t.cache_read_tokens)} cache read · ${fmtNum(t.cache_write_5m_tokens + t.cache_write_1h_tokens)} cache write` : 'uncached'),
    stat('Output tokens', fmtNum(t.output_tokens)));

  if (!t.requests) {
    body.replaceChildren(tiles, h('div', { class: 'empty mt' }, 'No Anthropic calls recorded in this period. Usage is recorded from the moment this version runs; earlier calls are not included.'));
    return;
  }

  const costCell = (r) => h('td', { class: 'num', title: exactUsd(r.cost_nanousd) + (r.unpriced ? ` + ${r.unpriced} unpriced` : '') },
    r.unpriced && !r.cost_nanousd ? h('span', { class: 'chip pink' }, 'price unknown') : fmtUsd(r.cost_nanousd));
  const tokenCells = (r) => [
    h('td', { class: 'num' }, fmtNum(r.requests)),
    h('td', { class: 'num' }, fmtNum(r.input_tokens + r.cache_read_tokens + r.cache_write_5m_tokens + r.cache_write_1h_tokens)),
    h('td', { class: 'num' }, fmtNum(r.output_tokens)),
    costCell(r),
  ];
  const table = (first, rows, extraHead, extra) => h('div', { class: 'table-wrap' }, h('table', { class: 'usage' },
    h('thead', {}, h('tr', {}, h('th', {}, first), extraHead ? h('th', {}, extraHead) : null,
      h('th', { class: 'num' }, 'Calls'), h('th', { class: 'num' }, 'Input'), h('th', { class: 'num' }, 'Output'), h('th', { class: 'num' }, 'Cost'))),
    h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.label), extra ? h('td', { class: 'muted' }, extra(r)) : null, tokenCells(r))))));

  body.replaceChildren(tiles,
    h('h3', { class: 'usage-h' }, 'By model'),
    table('Model', u.models.map((r) => ({ ...r, label: r.model })), 'Rate in / out per MTok',
      (r) => (r.rates ? `${fmtRate(r.rates.input)} / ${fmtRate(r.rates.output)}` : 'unknown')),
    h('h3', { class: 'usage-h' }, 'By task'),
    table('Task', u.tasks.map((r) => ({ ...r, label: r.task }))),
    h('h3', { class: 'usage-h' }, 'By day'),
    table('Day', u.days.map((r) => ({ ...r, label: r.day }))),
    h('p', { class: 'hint mb0 mt' }, `Calculated from the token counts Anthropic returns with each call and list prices as of ${u.prices_as_of} (`,
      h('a', { href: u.pricing_url, target: '_blank', rel: 'noopener noreferrer' }, 'pricing'),
      '). Refusals that fall back to another model are counted as billed, so the total can be slightly above your invoice. Hover a cost for the exact value.'));
}

// ── Admin ───────────────────────────────────────────────────────────────────

async function viewAdmin(main) {
  let data, settings;
  try { [data, settings] = await Promise.all([api('GET', '/api/admin/users'), api('GET', '/api/admin/settings')]); } catch (e) { toast(e.message, 'err'); return; }
  const reload = () => viewAdmin(main);

  const rows = data.users.map((u) => {
    const permBoxes = data.permissions.map((p) => {
      const cb = h('input', { type: 'checkbox', checked: u.is_admin || u.permissions.includes(p), disabled: u.is_admin });
      cb.addEventListener('change', async () => {
        const perms = data.permissions.filter((x) => (x === p ? cb.checked : u.permissions.includes(x)));
        try { const r = await api('PATCH', `/api/admin/users/${u.id}`, { permissions: perms }); u.permissions = r.user.permissions; toast('Permissions updated.', 'ok'); }
        catch (e) { cb.checked = !cb.checked; toast(e.message, 'err'); }
      });
      return h('label', { class: 'check small' }, cb, p);
    });
    const actions = [];
    if (!u.is_root) {
      actions.push(h('button', { class: 'small', onclick: async () => {
        try { await api('PATCH', `/api/admin/users/${u.id}`, { is_admin: !u.is_admin }); toast('Role updated.', 'ok'); reload(); } catch (e) { toast(e.message, 'err'); }
      } }, u.is_admin ? 'Remove admin' : 'Make admin'));
    }
    if (!u.is_root || S.me.is_root) actions.push(h('button', { class: 'small', onclick: () => resetPasswordModal(u) }, 'Set password'));
    if (!u.is_root && u.id !== S.me.id) {
      actions.push(h('button', { class: 'small danger', onclick: async () => {
        if (!(await confirmDialog('Delete user', `Delete "${u.username}" with all their integrations, tasks and history?`, 'Delete', true))) return;
        try { await api('DELETE', `/api/admin/users/${u.id}`); toast('User deleted.', 'ok'); reload(); } catch (e) { toast(e.message, 'err'); }
      } }, 'Delete'));
    }
    return h('tr', {},
      h('td', {}, u.username),
      h('td', {}, h('span', { class: 'chip ' + (u.is_root ? 'pink' : u.is_admin ? 'aqua' : '') }, u.is_root ? 'owner' : u.is_admin ? 'admin' : 'user')),
      h('td', {}, h('div', { class: 'btn-row' }, permBoxes)),
      h('td', {}, h('div', { class: 'btn-row end' }, actions)));
  });

  const nu = h('input', { type: 'text', autocomplete: 'off' });
  const np = h('input', { type: 'password', autocomplete: 'new-password' });
  const na = h('input', { type: 'checkbox' });
  const addBtn = h('button', { class: 'primary', onclick: () => withBusy(addBtn, async () => {
    try {
      await api('POST', '/api/admin/users', { username: nu.value, password: np.value, is_admin: na.checked, permissions: data.permissions });
      toast('User created.', 'ok'); reload();
    } catch (e) { toast(e.message, 'err'); }
  }) }, 'Add user');

  page(main, 'Admin', 'Users and app-wide settings.', null,
    h('h2', {}, h('span', { class: 'dot pink' }), 'Registration'),
    h('div', { class: 'card' }, switchEl(settings.registration_enabled, async (on, input) => {
      try { await api('PUT', '/api/admin/settings', { registration_enabled: on }); toast(on ? 'Anyone who can reach this page can now create an account.' : 'Account creation disabled.', 'ok'); }
      catch (e) { input.checked = !on; toast(e.message, 'err'); }
    }, 'Allow account creation from the login page'),
    h('div', { class: 'hint small muted mt' }, 'Off by default. New accounts get the integrations and tasks permissions.')),
    h('h2', {}, h('span', { class: 'dot' }), 'Users'),
    h('div', { class: 'card table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'User'), h('th', {}, 'Role'), h('th', {}, 'Permissions'), h('th', {}))),
      h('tbody', {}, rows))),
    h('h2', {}, h('span', { class: 'dot lime' }), 'Add user'),
    h('div', { class: 'card' },
      h('div', { class: 'grid-2' }, field('Username', nu), field('Password', np, 'At least 10 characters.')),
      h('div', { class: 'btn-row' }, h('label', { class: 'check' }, na, 'Admin'), addBtn)));
}

function resetPasswordModal(u) {
  const pw = h('input', { type: 'password', autocomplete: 'new-password' });
  modal(`Set password for ${u.username}`, 'Their other sessions are signed out.', field('New password', pw, 'At least 10 characters.'), (close) => [
    h('button', { onclick: close }, 'Cancel'),
    h('button', { class: 'primary', onclick: async () => {
      try { await api('PATCH', `/api/admin/users/${u.id}`, { password: pw.value }); toast('Password set.', 'ok'); close(); } catch (e) { toast(e.message, 'err'); }
    } }, 'Save'),
  ]);
}

boot();
