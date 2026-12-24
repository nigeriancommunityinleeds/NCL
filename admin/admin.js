// NCL admin area.
// Sign-in with a code emailed to the staff member, then two-step sign-in with an authenticator app (required for all staff).
// What each person sees depends on their role; the database enforces the same rules.
//   admin    everything        editor   news and events        welfare  welfare enquiries
import { authClient, effectiveStatus, formatDate, METHOD_LABELS, money, PAYMENT_STATUS, STATUS_LABELS } from '../assets/js/ncl-auth.js';
import { h } from '../assets/js/ncl-core.js';
import { removeMenuLinks } from '../assets/js/ncl-menu.js';
import { cleanStory } from '../assets/js/ncl-cms-core.js?v=7';
import { coverPhoto, galleryField, storyEditor, tidyStory } from './story-editor.js?v=8';
import { answerText, FIELD_TYPES } from '../assets/js/ncl-forms.js?v=3';
import { FAMILY_AGES, FAMILY_RELATIONSHIPS } from '../assets/js/ncl-member-form.js?v=2';

const db = authClient('ncl-staff');

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const content = $('[data-content]');
const sheet = $('[data-sheet]');
let me = null;

const ROLE_LABELS = { admin: 'Admin', editor: 'Editor', welfare: 'Welfare team' };
const TOPICS = { services_employment: 'Services and employment', family: 'Family support', women: "Women's support", men: "Men's support", pensioners: 'Pensioners', food_box: 'Festive food box', other: 'Something else' };
const GENDERS = { female: 'Female', male: 'Male', prefer_not_to_say: 'Prefer not to say' };
const AGES = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
const CONNECTIONS = { birth: 'Nigerian by birth', ancestry: 'By ancestry and descent', marriage: 'By marriage', naturalisation: 'By naturalisation', adoption: 'By adoption' };

// ---------------------------------------------------------------------------
// Icons (Lucide, 24px grid, 1.75 stroke)
// ---------------------------------------------------------------------------

const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/>',
  events: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  members: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  memberAdd: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  payments: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  welfare: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  messages: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  settings: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  staff: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  website: '<rect x="2" y="3" width="20" height="18" rx="2"/><path d="M2 8h20M6 5.5h.01M9 5.5h.01"/><path d="m14.5 12.5 2 2-4.5 4.5H10v-2Z"/>',
  pencil: '<path d="M21.17 6.81a2.83 2.83 0 0 0-4-4L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5Z"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
  forms: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v2h6V3M9 10h6M9 14h6M9 18h3"/>',
  gallery: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
};
const iconMarkup = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name]}</svg>`;
const icon = (name) => h('span', { class: 'icon', html: iconMarkup(name) });

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

// A short notice in the corner after something is saved or deleted. Stays 6 seconds, or until closed.
let toastTimer;
function toast(message, { kind = 'ok', link } = {}) {
  let box = document.querySelector('.toast');
  if (!box) {
    box = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(box);
  }
  const close = h('button', { class: 'toast__close', type: 'button', 'aria-label': 'Close' }, '×');
  close.addEventListener('click', () => { box.hidden = true; });
  box.className = `toast toast--${kind}`;
  box.replaceChildren(
    h('span', { class: 'toast__icon', html: iconMarkup(kind === 'ok' ? 'check' : 'alert') }),
    h('p', { class: 'toast__text' }, message, link && ' ', link && h('a', { href: link.href, target: '_blank', rel: 'noopener' }, link.label)),
    close);
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 6000);
}

function setStatus(element, kind, message) {
  element.className = `status status--${kind}`;
  element.textContent = message;
  element.hidden = false;
  if (kind !== 'busy') element.focus();
}
const statusBox = () => h('p', { class: 'status', role: 'status', tabindex: '-1', hidden: true });

function friendly(error) {
  if (!error) return '';
  if (error.code === '23505') return 'That is already in use. Please choose a different web address or value.';
  if (error.code === '42501') return 'You do not have permission to do that.';
  if (error.code === '23514') return 'One of the values is not allowed. Check the format and length of each field.';
  return error.message || String(error);
}

function field(label, control, { wide = false, hint = '' } = {}) {
  const id = control.id || `f-${Math.random().toString(36).slice(2, 9)}`;
  control.id = id;
  return h('div', { class: `field-row${wide ? ' wide' : ''}` }, h('label', { for: id }, label), control, hint && h('small', {}, hint));
}
const input = (name, value = '', attrs = {}) => h('input', { name, value: value ?? '', ...attrs });
const textarea = (name, value = '', attrs = {}) => { const t = h('textarea', { name, rows: 4, ...attrs }); t.value = value ?? ''; return t; };
function select(name, value, options, attrs = {}) {
  const s = h('select', { name, ...attrs }, Object.entries(options).map(([key, label]) => h('option', { value: key }, label)));
  s.value = value ?? '';
  return s;
}
function checkbox(name, label, checked) {
  const box = h('input', { type: 'checkbox', name });
  box.checked = Boolean(checked);
  return h('label', { class: 'checkbox-row wide' }, box, label);
}

const slugify = (text) => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);
const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
const formatDateTime = (iso) => (iso ? dateTime.format(new Date(iso)) : '');
const badge = (key, label) => h('span', { class: `badge badge--${key}` }, label ?? key);
const poundsToPence = (value) => Math.round(Number(String(value).replace(/[£,\s]/g, '')) * 100);

function pageHead(title, subtitle, ...actions) {
  return h('header', { class: 'page-head' }, h('div', {}, h('h1', {}, title), subtitle && h('p', {}, subtitle)), actions.length > 0 && h('div', { class: 'toolbar' }, actions));
}

function dataTable(columns, rows, rowFn, emptyText = 'Nothing here yet.') {
  if (!rows.length) return h('div', { class: 'table-wrap' }, h('p', { class: 'empty' }, emptyText));
  return h('div', { class: 'table-wrap' },
    h('table', {}, h('thead', {}, h('tr', {}, columns.map((c) => h('th', { scope: 'col' }, c)))), h('tbody', {}, rows.map(rowFn))));
}

function openSheet(...nodes) {
  document.querySelector('.toast')?.setAttribute('hidden', '');
  $('[data-sheet-body]').replaceChildren(...nodes);
  if (!sheet.open) sheet.showModal();
  $('input, select, textarea', sheet)?.focus();
}
const closeSheet = () => sheet.close();

function render(...nodes) {
  content.replaceChildren(...nodes);
}

async function run(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

function formValues(form) {
  const values = {};
  for (const element of form.elements) {
    if (!element.name) continue;
    values[element.name] = element.type === 'checkbox' ? element.checked : element.value.trim();
  }
  return values;
}

// A save button handler with busy and error states.
function onSubmit(form, handler) {
  const status = $('.status', form) ?? form.appendChild(statusBox());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = event.submitter ?? $('[type="submit"]', form);
    button.disabled = true;
    setStatus(status, 'busy', 'Saving…');
    try {
      const message = await handler(formValues(form), event.submitter);
      if (message) setStatus(status, 'ok', message);
      else status.hidden = true;
    } catch (error) {
      setStatus(status, 'error', friendly(error));
    } finally {
      button.disabled = false;
    }
  });
}

// ---------------------------------------------------------------------------
// Sign-in by emailed code, then two-step sign-in
// ---------------------------------------------------------------------------

function showGate(name) {
  $('[data-view="gate"]').hidden = false;
  $('[data-view="app"]').hidden = true;
  $$('[data-gate]').forEach((element) => { element.hidden = element.dataset.gate !== name; });
  $(`[data-gate="${name}"] input`)?.focus();
}

async function gate() {
  const { data } = await db.auth.getSession();
  const session = data.session;
  if (!session) return showGate('signin');

  const { data: staff } = await db.from('staff').select('*').eq('user_id', session.user.id).maybeSingle();
  if (!staff) return showGate('denied');
  me = { ...staff, email: session.user.email };

  const { data: level } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (level.currentLevel === 'aal2') return startApp();
  if (level.nextLevel === 'aal2') return showGate('verify');
  return startEnroll();
}

let enrollingFactor = null;
async function startEnroll() {
  const { data: factors } = await db.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.status !== 'verified') await db.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'NCL admin' });
  if (error) {
    showGate('enroll');
    return setStatus($('[data-gate="enroll"] .status'), 'error', friendly(error));
  }
  enrollingFactor = data.id;
  $('[data-qr]').replaceChildren(h('img', { class: 'gate__qr', src: data.totp.qr_code, alt: 'QR code for your authenticator app', width: 180, height: 180 }));
  $('[data-secret]').textContent = data.totp.secret;
  showGate('enroll');
}

let codeEmail = '';

$('[data-gate="signin"]').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('.status', form);
  if (!form.reportValidity()) return;
  codeEmail = form.elements.email.value.trim().toLowerCase();
  setStatus(status, 'busy', 'Sending…');
  // shouldCreateUser: false, so only existing accounts get a code. The next screen reads the same either way.
  // The email has a 6-digit code (custom template) and a link; either one signs in.
  const { error } = await db.auth.signInWithOtp({ email: codeEmail, options: { shouldCreateUser: false, emailRedirectTo: new URL('./', location.href).href } });
  if (error && /rate|seconds|too many/i.test(error.message)) return setStatus(status, 'error', 'A code was sent a moment ago. Wait a minute, then try again.');
  // "Signups not allowed" means no account with this email: carry on as normal so the page does not reveal who is staff.
  if (error && !/signup|not allowed|not found/i.test(error.message)) return setStatus(status, 'error', 'We could not send the code. Check your internet connection and try again.');
  status.hidden = true;
  $('[data-code-email]').textContent = codeEmail;
  showGate('email-code');
});

$('[data-gate="email-code"]').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('.status', form);
  if (!form.reportValidity()) return;
  setStatus(status, 'busy', 'Checking…');
  const { error } = await db.auth.verifyOtp({ email: codeEmail, token: form.elements.code.value.replace(/\D/g, ''), type: 'email' });
  if (error) return setStatus(status, 'error', 'That code did not work. Check you typed the newest code, or send a new one.');
  status.hidden = true;
  form.reset();
  gate();
});

$('[data-code-back]').addEventListener('click', () => {
  $('[data-gate="email-code"]').reset();
  $('[data-gate="email-code"] .status').hidden = true;
  showGate('signin');
});

$('[data-gate="enroll"]').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('.status', form);
  if (!form.reportValidity()) return;
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId: enrollingFactor, code: form.elements.code.value.trim() });
  if (error) return setStatus(status, 'error', 'That code did not work. Check the time on your phone is correct and try the newest code.');
  form.reset();
  gate();
});

$('[data-gate="verify"]').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('.status', form);
  if (!form.reportValidity()) return;
  const { data: factors } = await db.auth.mfa.listFactors();
  const factor = factors.totp.find((item) => item.status === 'verified');
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code: form.elements.code.value.trim() });
  if (error) return setStatus(status, 'error', 'That code did not work. Try the newest code from your app.');
  form.reset();
  gate();
});

$$('[data-sign-out]').forEach((button) => button.addEventListener('click', async () => {
  await db.auth.signOut();
  location.replace(location.pathname);
}));

// ---------------------------------------------------------------------------
// Theme and phone menu
// ---------------------------------------------------------------------------

const themeButton = $('[data-theme-toggle]');
function showTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  themeButton.replaceChildren(icon(dark ? 'sun' : 'moon'));
  themeButton.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  themeButton.title = themeButton.getAttribute('aria-label');
}
themeButton.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('ncl-admin-theme', next);
  showTheme();
});
showTheme();

const menuButton = $('[data-menu]');
menuButton.replaceChildren(icon('menu'));
function setMenu(open) {
  $('[data-sidebar]').classList.toggle('is-open', open);
  $('[data-scrim]').hidden = !open;
  menuButton.setAttribute('aria-expanded', String(open));
}
menuButton.addEventListener('click', () => setMenu(true));
$('[data-scrim]').addEventListener('click', () => setMenu(false));
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setMenu(false); });
$('[data-site-link]').prepend(icon('external'));
$$('[data-icon]').forEach((element) => element.replaceChildren(icon(element.dataset.icon)));

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

const GROUPS = ['Main', 'Website', 'Membership', 'Community', 'Administration'];
const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', group: 'Main', icon: 'dashboard', roles: ['admin', 'editor', 'welfare'], render: renderDashboard },
  { id: 'website', label: 'Pages', group: 'Website', icon: 'website', roles: ['admin', 'editor'], render: renderWebsite },
  { id: 'news', label: 'News', group: 'Website', icon: 'news', roles: ['admin', 'editor'], render: renderNews },
  { id: 'events', label: 'Events', group: 'Website', icon: 'events', roles: ['admin', 'editor'], render: renderEvents },
  { id: 'gallery', label: 'Gallery', group: 'Website', icon: 'gallery', roles: ['admin', 'editor'], render: renderGallery },
  { id: 'forms', label: 'Forms', group: 'Website', icon: 'forms', roles: ['admin', 'editor'], render: renderForms, count: () => db.from('form_responses').select('id', { count: 'exact', head: true }).eq('status', 'new') },
  { id: 'members', label: 'Members', group: 'Membership', icon: 'members', roles: ['admin'], render: renderMembers },
  { id: 'payments', label: 'Payments', group: 'Membership', icon: 'payments', roles: ['admin'], render: renderPayments, count: () => db.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending').neq('method', 'card') },
  { id: 'welfare', label: 'Welfare', group: 'Community', icon: 'welfare', roles: ['admin', 'welfare'], render: renderWelfare, count: () => db.from('welfare_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'new') },
  { id: 'messages', label: 'Messages', group: 'Community', icon: 'messages', roles: ['admin'], render: renderMessages, count: () => db.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'new') },
  { id: 'settings', label: 'Settings', group: 'Administration', icon: 'settings', roles: ['admin'], render: renderSettings },
  { id: 'staff', label: 'Staff', group: 'Administration', icon: 'staff', roles: ['admin'], render: renderStaff },
];
const allowed = () => SECTIONS.filter((section) => section.roles.includes(me.role));

async function refreshCounts() {
  for (const section of allowed().filter((s) => s.count)) {
    const { count } = await section.count();
    const badgeEl = $(`[data-count="${section.id}"]`);
    if (badgeEl) {
      badgeEl.textContent = count || '';
      badgeEl.hidden = !count;
    }
  }
}

function startApp() {
  // Back to the website editor, when that is where sign-in started (?next=about.html?edit).
  const next = new URLSearchParams(location.search).get('next') ?? '';
  if (/^[a-z0-9-]*(\.html)?(\?[a-z0-9=&-]*)?$/i.test(next) && /[?&]edit\b/.test(next) && ['admin', 'editor'].includes(me.role)) {
    location.replace(`../${next}`);
    return;
  }
  $('[data-view="gate"]').hidden = true;
  $('[data-view="app"]').hidden = false;
  const name = me.full_name || me.email;
  $('[data-me-name]').textContent = name;
  $('[data-me-role]').textContent = ROLE_LABELS[me.role];
  $('[data-me-initial]').textContent = name.trim().charAt(0).toUpperCase();
  $('[data-year]').textContent = new Date().getFullYear();
  $('[data-nav]').replaceChildren(...GROUPS.map((group) => {
    const items = allowed().filter((section) => section.group === group);
    if (!items.length) return null;
    return h('div', { class: 'nav-group' },
      group !== 'Main' && h('p', { class: 'nav-group__label' }, group),
      h('ul', {}, items.map((section) => h('li', {}, h('a', { class: 'nav-link', href: `#${section.id}`, 'data-section': section.id },
        icon(section.icon), h('span', {}, section.label), h('span', { class: 'count', 'data-count': section.id, hidden: true }))))));
  }).filter(Boolean));
  window.addEventListener('hashchange', route);
  route();
  refreshCounts();
}

async function route() {
  const [id, action] = (location.hash.replace('#', '') || 'dashboard').split(':');
  const section = allowed().find((s) => s.id === id) ?? allowed()[0];
  setMenu(false);
  $('[data-crumb]').textContent = section.label;
  $$('[data-section]').forEach((link) => (link.dataset.section === section.id ? link.setAttribute('aria-current', 'page') : link.removeAttribute('aria-current')));
  render(h('p', { class: 'empty' }, 'Loading…'));
  try {
    await section.render();
    if (action === 'new') $('[data-new]')?.click();
  } catch (error) {
    render(pageHead(section.label), h('p', { class: 'status status--error' }, `Could not load this page: ${friendly(error)}`));
  }
  content.focus({ preventScroll: true });
  document.title = `${section.label} · NCL admin`;
}
const reload = () => { route(); refreshCounts(); };

// --- Dashboard ----------------------------------------------------------------
const headCount = async (query) => (await query).count ?? 0;
const monthShort = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'Europe/London' });
const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });

function statCard(section, label, value, iconName, note, tone = 'none') {
  return h('a', { class: 'stat', href: `#${section}` },
    h('span', { class: 'stat__top' }, h('span', { class: 'stat__label' }, label), h('span', { class: 'stat__icon' }, icon(iconName))),
    h('span', { class: 'stat__value' }, value),
    note && badge(tone, note));
}

function card(title, { subtitle = '', link = null, flush = false } = {}, ...body) {
  return h('section', { class: `card${flush ? ' card--flush' : ''}` },
    h('div', { class: 'card__head' },
      h('div', {}, h('h2', {}, title), subtitle && h('p', {}, subtitle)),
      link && h('a', { href: link[1] }, link[0])),
    ...body);
}

const emptyNote = (title, text) => h('p', { class: 'empty' }, h('strong', {}, title), text);

function quickActions(items) {
  const bar = h('nav', { class: 'quick', 'aria-label': 'Quick actions' },
    items.map(([label, href, iconName, external]) => h('a', { href, ...(external ? { target: '_blank', rel: 'noopener' } : {}) }, icon(iconName), label)));
  if (items.length < 4) bar.style.gridTemplateColumns = `repeat(${items.length}, minmax(0, 1fr))`;
  return bar;
}

// New members per month for the last six months, the current month in the accent.
function memberChart(rows) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const counts = months.map((m) => rows.filter((r) => {
    const d = new Date(r.created_at);
    return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
  }).length);
  const max = Math.max(1, ...counts);
  const summary = months.map((m, i) => `${monthShort.format(m)}: ${counts[i]}`).join(', ');
  return h('div', { class: 'chart', role: 'img', 'aria-label': `New members per month. ${summary}` },
    months.map((m, i) => {
      const fill = h('span', { class: `chart__fill${i === 5 ? ' chart__fill--now' : ''}${counts[i] ? '' : ' chart__fill--zero'}` });
      fill.style.height = `${Math.max(4, Math.round((counts[i] / max) * 128))}px`;
      return h('div', { class: 'chart__bar' },
        h('span', { class: 'chart__value' }, counts[i] || ''),
        h('span', { class: 'chart__track' }, fill),
        h('span', { class: 'chart__label' }, monthShort.format(m)));
    }));
}

function upcomingList(events) {
  if (!events.length) return emptyNote('No upcoming events', 'Add one so it shows on the website.');
  return h('ul', { class: 'upcoming' }, events.map((e) => {
    const start = e.starts_at ? new Date(e.starts_at) : null;
    return h('li', {}, h('a', { href: '#events' },
      start
        ? h('span', { class: 'date-tile' }, h('strong', {}, start.getDate()), h('span', {}, monthShort.format(start)))
        : h('span', { class: 'date-tile date-tile--undated' }, icon('events'), h('span', {}, e.is_ongoing ? 'Ongoing' : 'Date TBC')),
      h('span', { class: 'upcoming__text' }, h('strong', {}, e.title), h('span', {}, e.venue || e.date_label || ''))));
  }));
}

function activityList(items) {
  if (!items.length) return emptyNote('Nothing yet', 'New members, payments, enquiries and messages show here.');
  return h('ol', { class: 'timeline' }, items.slice(0, 8).map((item) =>
    h('li', {}, h('a', { href: item.href }, item.text), h('small', {}, formatDateTime(item.at)))));
}

async function renderDashboard() {
  const today = new Date().toISOString();
  const role = me.role;
  const upcomingQuery = () => db.from('events').select('title, venue, date_label, starts_at, is_ongoing')
    .eq('status', 'published').or(`is_ongoing.eq.true,starts_at.gte.${today}`)
    .order('starts_at', { ascending: true, nullsFirst: false }).limit(4);

  const head = pageHead('Dashboard', longDate.format(new Date()));

  if (role === 'admin') {
    const sixMonthsAgo = new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1).toISOString();
    const [active, awaiting, toCheck, newWelfare, inProgress, newMessages, recentMembers, checkRows, upcoming, msgs, welfare] = await Promise.all([
      headCount(db.from('members').select('id', { count: 'exact', head: true }).eq('status', 'active').gte('expires_on', today.slice(0, 10))),
      headCount(db.from('members').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
      headCount(db.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending').neq('method', 'card')),
      headCount(db.from('welfare_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'new')),
      headCount(db.from('welfare_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'in_progress')),
      headCount(db.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'new')),
      run(db.from('members').select('first_name, last_name, created_at').gte('created_at', sixMonthsAgo).order('created_at', { ascending: false })),
      run(db.from('payments').select('id, method, amount_pence, paid_on, created_at, members (first_name, last_name, reference)').eq('status', 'pending').neq('method', 'card').order('created_at', { ascending: false }).limit(5)),
      run(upcomingQuery()),
      run(db.from('contact_messages').select('name, subject, created_at').order('created_at', { ascending: false }).limit(4)),
      run(db.from('welfare_enquiries').select('name, topic, created_at').order('created_at', { ascending: false }).limit(4)),
    ]);
    const activity = [
      ...recentMembers.slice(0, 4).map((m) => ({ at: m.created_at, text: `${m.first_name} ${m.last_name} registered as a member`, href: '#members' })),
      ...checkRows.map((p) => ({ at: p.created_at, text: `${p.members?.first_name ?? 'A member'} reported a ${METHOD_LABELS[p.method].toLowerCase()} payment`, href: '#payments' })),
      ...msgs.map((m) => ({ at: m.created_at, text: `Message from ${m.name}: ${m.subject}`, href: '#messages' })),
      ...welfare.map((w) => ({ at: w.created_at, text: `Welfare enquiry from ${w.name} (${TOPICS[w.topic] ?? w.topic})`, href: '#welfare' })),
    ].sort((a, b) => b.at.localeCompare(a.at));

    render(head,
      h('div', { class: 'stats' },
        statCard('members', 'Active members', active, 'members', `${awaiting} awaiting payment`, awaiting ? 'pending' : 'none'),
        statCard('payments', 'Payments to check', toCheck, 'payments', toCheck ? 'Check the bank' : 'All up to date', toCheck ? 'pending' : 'confirmed'),
        statCard('welfare', 'New welfare enquiries', newWelfare, 'welfare', `${inProgress} in progress`, newWelfare ? 'new' : 'none'),
        statCard('messages', 'New messages', newMessages, 'messages', newMessages ? 'Waiting for a reply' : 'All read', newMessages ? 'new' : 'none')),
      h('div', { class: 'dash' },
        h('div', { class: 'dash__col' },
          card('New members per month', { subtitle: 'Registrations in the last six months' }, memberChart(recentMembers)),
          quickActions([['Add news', '#news:new', 'plus'], ['Add event', '#events:new', 'events'], ['Check payments', '#payments', 'payments'], ['Edit website', '#website', 'pencil']]),
          card('Payments to check', { link: ['View all', '#payments'], flush: true },
            dataTable(['Member', 'Method', 'Paid on', 'Amount'], checkRows, (p) => h('tr', {},
              h('td', {}, h('span', { class: 'row-title' }, `${p.members?.first_name ?? ''} ${p.members?.last_name ?? ''}`), h('span', { class: 'row-sub' }, p.members?.reference)),
              h('td', {}, METHOD_LABELS[p.method]),
              h('td', { class: 'num' }, formatDate(p.paid_on || p.created_at)),
              h('td', { class: 'num' }, p.amount_pence ? money(p.amount_pence) : '')), 'Nothing to check. Bank payments are up to date.'))),
        h('div', { class: 'dash__col' },
          card('Coming up', { link: ['All events', '#events'] }, upcomingList(upcoming)),
          card('Recent activity', {}, activityList(activity)))));
    return;
  }

  if (role === 'editor') {
    const [published, drafts, upcoming, latest] = await Promise.all([
      headCount(db.from('news').select('id', { count: 'exact', head: true }).eq('status', 'published')),
      headCount(db.from('news').select('id', { count: 'exact', head: true }).eq('status', 'draft')),
      run(upcomingQuery()),
      run(db.from('news').select('title, status, published_at, updated_at').order('updated_at', { ascending: false }).limit(5)),
    ]);
    render(head,
      h('div', { class: 'stats' },
        statCard('news', 'Published news', published, 'news', drafts ? `${drafts} draft${drafts === 1 ? '' : 's'}` : 'No drafts', drafts ? 'draft' : 'none'),
        statCard('events', 'Upcoming events', upcoming.length, 'events', upcoming[0]?.starts_at ? `Next ${formatDate(upcoming[0].starts_at)}` : 'None dated', 'none')),
      h('div', { class: 'dash' },
        h('div', { class: 'dash__col' },
          quickActions([['Add news', '#news:new', 'plus'], ['Add event', '#events:new', 'events'], ['Edit website', '#website', 'pencil'], ['News page', '../news.html', 'external', true]]),
          card('Latest news', { link: ['All news', '#news'], flush: true },
            dataTable(['Title', 'Status', 'Updated'], latest, (n) => h('tr', {},
              h('td', {}, h('span', { class: 'row-title' }, n.title)),
              h('td', {}, badge(n.status, n.status === 'published' ? 'Published' : 'Draft')),
              h('td', { class: 'num' }, formatDateTime(n.updated_at))), 'No news yet.'))),
        h('div', { class: 'dash__col' }, card('Coming up', { link: ['All events', '#events'] }, upcomingList(upcoming)))));
    return;
  }

  // Welfare team
  const [newCount, inProgress, latest] = await Promise.all([
    headCount(db.from('welfare_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'new')),
    headCount(db.from('welfare_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'in_progress')),
    run(db.from('welfare_enquiries').select('name, topic, status, created_at').order('created_at', { ascending: false }).limit(6)),
  ]);
  render(head,
    h('div', { class: 'stats' },
      statCard('welfare', 'New enquiries', newCount, 'welfare', newCount ? 'Not yet picked up' : 'None waiting', newCount ? 'new' : 'none'),
      statCard('welfare', 'In progress', inProgress, 'messages', 'Being handled', 'none')),
    card('Latest enquiries', { link: ['All enquiries', '#welfare'], flush: true },
      dataTable(['Name', 'Topic', 'Received', 'Status'], latest, (w) => h('tr', {},
        h('td', {}, h('span', { class: 'row-title' }, w.name)),
        h('td', {}, TOPICS[w.topic] ?? w.topic),
        h('td', { class: 'num' }, formatDateTime(w.created_at)),
        h('td', {}, badge(w.status, w.status.replace('_', ' ')))), 'No enquiries yet.')));
}

// --- Website pages ------------------------------------------------------------
// The pages themselves are edited on the page (the website editor, ../<page>.html?edit).
const BUILT_PAGES = [
  ['index', 'Home'], ['about', 'About us'], ['programmes', 'Programmes'], ['nigeria-house', 'Nigeria House'],
  ['events', 'Events'], ['news', 'News'], ['welfare', 'Welfare and support'], ['membership', 'Membership'],
  ['contact', 'Contact'], ['privacy', 'Privacy policy'],
];

async function renderWebsite() {
  const [published, drafts, versions] = await Promise.all([
    run(db.from('site_pages').select('path, is_custom, title, published_at')),
    run(db.from('site_drafts').select('path, is_custom, title, updated_at, publish_at')),
    run(db.from('site_versions').select('path, published_at').order('published_at', { ascending: false }).limit(8)),
  ]);
  const pub = new Map(published.map((r) => [r.path, r]));
  const draft = new Map(drafts.map((r) => [r.path, r]));
  const customPaths = [...new Set([...published, ...drafts].filter((r) => r.is_custom).map((r) => r.path))];
  const nameOf = (path) => (path === '_layout' ? 'Header, menu and footer (every page)'
    : BUILT_PAGES.find(([p]) => p === path)?.[1] ?? (draft.get(path) ?? pub.get(path))?.title?.replace(/ \| Nigerian Community Leeds$/, '') ?? path);
  const fileOf = (path) => (path === '_layout' ? 'index.html' : BUILT_PAGES.some(([p]) => p === path) ? `${path}.html` : path);
  const editUrl = (path, extra = '') => { const f = fileOf(path); return `../${f}${f.includes('?') ? '&' : '?'}edit${extra}`; };

  const rows = [...BUILT_PAGES.map(([p]) => p), ...customPaths, '_layout'].map((path) => ({ path, custom: customPaths.includes(path) }));
  const status = (path) => {
    if (draft.get(path)?.publish_at) return badge('pending', `Scheduled ${formatDateTime(draft.get(path).publish_at)}`);
    if (draft.has(path)) return badge('draft', pub.has(path) || !draft.get(path).is_custom ? 'Changes not published' : 'New, not published');
    return badge('published', 'Published');
  };

  const publishDrafts = async (paths) => {
    const names = paths.map(nameOf);
    if (!confirm(`Publish the changes to: ${names.join(', ')}?\n\nEveryone visiting the website will see them straight away.`)) return;
    const failed = [];
    for (const path of paths) {
      const { error } = await db.rpc('publish_site_page', { p_path: path });
      if (error && error.code !== 'P0002') failed.push(`${nameOf(path)}: ${friendly(error)}`);
    }
    if (failed.length) alert(`Could not publish ${failed.join('; ')}`);
    reload();
  };
  // Scheduled pages wait for their time; Publish on their row sends them now.
  const ready = drafts.filter((d) => !d.publish_at);
  const publishAll = ready.length > 0 && h('button', { class: 'btn btn--primary', type: 'button' }, `Publish all changes (${ready.length})`);
  if (publishAll) publishAll.addEventListener('click', () => publishDrafts(ready.map((d) => d.path)));
  const addButton = h('button', { class: drafts.length ? 'btn' : 'btn btn--primary', type: 'button', 'data-new': '' }, icon('plus'), 'Add a page');
  addButton.addEventListener('click', () => { location.href = '../index.html?edit&new'; });

  const note = sessionStorage.getItem('ncl-admin-note');
  sessionStorage.removeItem('ncl-admin-note');
  render(
    note && h('p', { class: 'status status--ok' }, note),
    pageHead('Pages', 'Change any words, photos, buttons and sections on the website, or add new pages.', addButton, ...(publishAll ? [publishAll] : [])),
    card('How to edit', {},
      h('ol', { class: 'steps' },
        h('li', {}, 'Choose Edit next to a page. It opens the real page.'),
        h('li', {}, 'Click any words to type over them. Click a photo or button to change it. Point at a section to move, copy or delete it, or to add a new one.'),
        h('li', {}, 'Changes save as you go but stay private until you choose Publish. History lets you go back to an earlier version.'))),
    card('Website pages', { flush: true },
      dataTable(['Page', 'Status', 'Last published', ''], rows, ({ path, custom }) => {
        const del = !custom ? null : h('button', { class: 'btn btn--small btn--danger', type: 'button' }, 'Delete');
        del?.addEventListener('click', async () => {
          if (!confirm(`Delete the page "${nameOf(path)}"? It is taken out of the menu too (publish the header, menu and footer afterwards). Links to it on other pages will stop working.`)) return;
          try {
            await takeOutOfMenu(path);
            await run(db.rpc('delete_site_page', { p_path: path }));
            reload();
          } catch (error) { alert(friendly(error)); }
        });
        const pub1 = !draft.has(path) ? null : h('button', { class: 'btn btn--small', type: 'button' }, 'Publish');
        pub1?.addEventListener('click', () => publishDrafts([path]));
        return h('tr', {},
          h('td', {}, h('span', { class: 'row-title' }, nameOf(path)), h('span', { class: 'row-sub' }, path === '_layout' ? 'Edit from any page' : fileOf(path))),
          h('td', {}, status(path)),
          h('td', { class: 'num' }, formatDateTime(pub.get(path)?.published_at) || 'As built'),
          h('td', { class: 'actions' },
            h('a', { class: 'btn btn--small btn--primary', href: editUrl(path) }, 'Edit'),
            pub1,
            path !== '_layout' && h('a', { class: 'btn btn--small', href: editUrl(path, '&copy'), title: 'Make a new page that starts as a copy of this one' }, 'Copy'),
            (pub.has(path) || !custom) && path !== '_layout' && h('a', { class: 'btn btn--small', href: `../${fileOf(path)}`, target: '_blank', rel: 'noopener' }, 'View'),
            del));
      })),
    card('Recently published', {},
      versions.length
        ? h('ol', { class: 'timeline' }, versions.map((v) => h('li', {}, h('a', { href: editUrl(v.path) }, nameOf(v.path)), h('small', {}, formatDateTime(v.published_at)))))
        : emptyNote('Nothing published yet', 'Pages show what was built until changes are published from the editor.')),
  );
}

// Remove a deleted page's links from the header, phone menu and footer, as a draft of the layout.
// The layout starts from its draft, else what was published, else the built homepage.
async function takeOutOfMenu(slug) {
  const doc = document.implementation.createHTMLDocument('');
  let regions = (await run(db.from('site_drafts').select('regions').eq('path', '_layout').maybeSingle()))?.regions
    ?? (await run(db.from('site_pages').select('regions').eq('path', '_layout').maybeSingle()))?.regions;
  if (!regions) {
    const built = new DOMParser().parseFromString(await (await fetch('../index.html')).text(), 'text/html');
    regions = Object.fromEntries([...built.querySelectorAll('[data-region]')].map((el) => {
      el.querySelectorAll('[aria-current]').forEach((a) => a.removeAttribute('aria-current'));
      return [el.dataset.region, el.innerHTML];
    }));
  }
  const roots = Object.fromEntries(Object.entries(regions).map(([name, html]) => {
    const box = doc.createElement('div');
    box.innerHTML = html;
    return [name, box];
  }));
  if (!removeMenuLinks({ header: roots.header, menu: roots.menu, footer: roots.footer }, slug)) return;
  const next = Object.fromEntries(Object.entries(roots).map(([name, box]) => [name, box.innerHTML]));
  await run(db.from('site_drafts').upsert({ path: '_layout', is_custom: false, title: '', description: '', regions: next, updated_at: new Date().toISOString() }));
}

// --- News -------------------------------------------------------------------
async function renderNews() {
  const rows = await run(db.from('news').select('*').order('published_at', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false }));
  render(
    pageHead('News', 'Announcements and community information on the News page and homepage.', h('button', { class: 'btn btn--primary', type: 'button', 'data-new': '' }, 'Add news')),
    dataTable(['Title', 'Status', 'Published', ''], rows, (row) => h('tr', {},
      h('td', {}, h('span', { class: 'row-title' }, row.title), h('span', { class: 'row-sub' }, row.summary.slice(0, 110))),
      h('td', {}, badge(row.status, row.status === 'published' ? 'Published' : 'Draft')),
      h('td', { class: 'num' }, formatDateTime(row.published_at)),
      h('td', { class: 'actions' },
        row.status === 'published' && h('a', { class: 'btn btn--small', href: `../news.html?story=${row.slug}`, target: '_blank', rel: 'noopener' }, 'View'),
        h('button', { class: 'btn btn--small', type: 'button', 'data-edit': row.id }, 'Edit'))), 'No news yet. Add the first story.'));
  const categories = [...new Set(rows.map((r) => r.category).filter(Boolean))].sort();
  $('[data-new]').addEventListener('click', () => editNews({}, categories));
  $$('[data-edit]').forEach((button) => button.addEventListener('click', () => editNews(rows.find((r) => r.id === button.dataset.edit), categories)));
}

function editNews(item, categories = []) {
  const isNew = !item.id;
  const story = storyEditor({ value: item.body ?? '', db });
  const form = h('form', { class: 'form-grid form-grid--story', novalidate: true },
    field('Title', input('title', item.title, { required: true, minlength: 3, maxlength: 200 }), { wide: true }),
    field('Web address', input('slug', item.slug, { required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', maxlength: 120 }), { wide: true, hint: 'Lower-case words joined by hyphens. Filled in from the title.' }),
    field('Short summary', textarea('summary', item.summary, { rows: 2, maxlength: 400 }), { wide: true, hint: 'Shown on news cards and under the title. One or two sentences.' }),
    field('Category', input('category', item.category, { maxlength: 60, list: 'news-categories', placeholder: 'For example: Community' }), { hint: 'Shown on the photo. Pick one used before to group stories.' }),
    field('Written by', input('author', item.author, { maxlength: 80, placeholder: 'NCL' }), { hint: 'Leave empty to show “By NCL”.' }),
    h('datalist', { id: 'news-categories' }, categories.map((name) => h('option', { value: name }))),
    coverPhoto({ url: item.image_url, alt: item.image_alt, db }),
    story.element,
    field('Tags', input('tags', (item.tags || []).join(', '), { placeholder: 'For example: Welfare, Families, Christmas' }), { wide: true, hint: 'Separate with commas. Up to 10. Visitors can click a tag to see matching stories.' }),
    field('Status', select('status', item.status ?? 'draft', { draft: 'Draft (hidden)', published: 'Published' })),
    field('Publish date', input('published_at', toLocalInput(item.published_at), { type: 'datetime-local' }), { hint: 'Leave empty to use the moment you publish.' }),
    h('div', { class: 'form-actions wide' },
      h('button', { class: 'btn btn--primary', type: 'submit' }, isNew ? 'Save' : 'Save changes'),
      h('span', { class: 'spacer' }),
      !isNew && h('button', { class: 'btn btn--danger', type: 'button', 'data-delete': '' }, 'Delete'),
      statusBox()));

  const title = form.elements.title;
  const slug = form.elements.slug;
  let slugTouched = !isNew;
  slug.addEventListener('input', () => { slugTouched = true; });
  title.addEventListener('input', () => { if (!slugTouched) slug.value = slugify(title.value); });

  onSubmit(form, async (values) => {
    story.sync();
    const body = await cleanStory(tidyStory(form.elements.body.value));
    if (!body.replace(/<[^>]+>/g, '').trim() && !/<img/.test(body)) throw new Error('Write the story before saving.');
    if (body.length > 100000) throw new Error('The story is too long. Split it into two stories.');
    if (values.image_url && !/^https:\/\//.test(values.image_url)) throw new Error('The cover photo address must start with https://');
    const row = {
      title: values.title, slug: values.slug, summary: values.summary, body,
      image_url: values.image_url || null, image_alt: values.image_url ? (values.image_alt || '').trim() : '',
      category: values.category.slice(0, 60), author: values.author.slice(0, 80),
      tags: values.tags.split(',').map((t) => t.trim().slice(0, 40)).filter((t, i, all) => t && all.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i).slice(0, 10),
      status: values.status, published_at: fromLocalInput(values.published_at),
    };
    const saved = isNew
      ? await run(db.from('news').insert(row).select('slug, status, published_at'))
      : await run(db.from('news').update(row).eq('id', item.id).select('slug, status, published_at'));
    // No row back means the database refused the change (for example after signing out elsewhere).
    if (!saved?.length) throw new Error('The story was not saved. Sign in again, then try once more.');
    const after = saved[0];
    const view = { href: `../news.html?story=${after.slug}`, label: 'View story' };
    closeSheet();
    reload();
    if (after.status !== 'published') toast(isNew ? 'Story saved as a draft. It is hidden from the website.' : 'Story updated. It is a draft, so it is hidden from the website.');
    else if (new Date(after.published_at) > new Date()) toast(`Story ${isNew ? 'saved' : 'updated'}. It will appear on the website on ${formatDateTime(after.published_at)}.`);
    else toast(isNew ? 'Story published. It is now on the News page.' : 'Story updated. The changes are live on the website.', { link: view });
  });
  $('[data-delete]', form)?.addEventListener('click', async () => {
    if (!confirm(`Delete “${item.title}”? This cannot be undone.`)) return;
    try {
      const gone = await run(db.from('news').delete().eq('id', item.id).select('id'));
      if (!gone?.length) throw new Error('The story was not deleted. Sign in again, then try once more.');
      closeSheet();
      reload();
      toast(`“${item.title}” was deleted.`);
    } catch (error) {
      toast(friendly(error), { kind: 'error' });
    }
  });
  openSheet(h('h2', { id: 'sheet-title' }, isNew ? 'Add news' : 'Edit news'), h('p', { class: 'lede' }, 'Published stories appear on the News page and the homepage.'), form);
}

// --- Events -----------------------------------------------------------------
async function renderEvents() {
  const rows = await run(db.from('events').select('*').order('is_ongoing', { ascending: false }).order('starts_at', { ascending: false, nullsFirst: true }).order('sort_order'));
  const now = new Date().toISOString();
  const when = (row) => (row.starts_at ? formatDateTime(row.starts_at) : row.date_label || 'Date to be announced');
  const past = (row) => !row.is_ongoing && row.starts_at && (row.ends_at ?? row.starts_at) < now;
  render(
    pageHead('Events', 'Upcoming and past events on the Events page and homepage.', h('button', { class: 'btn btn--primary', type: 'button', 'data-new': '' }, 'Add event')),
    dataTable(['Event', 'When', 'Status', ''], rows, (row) => h('tr', {},
      h('td', {}, h('span', { class: 'row-title' }, row.title), h('span', { class: 'row-sub' }, [row.category, row.venue].filter(Boolean).join(' · '))),
      h('td', {}, when(row), past(row) && h('span', { class: 'row-sub' }, 'Past')),
      h('td', {}, badge(row.status, row.status === 'published' ? 'Published' : 'Draft')),
      h('td', { class: 'actions' }, h('button', { class: 'btn btn--small', type: 'button', 'data-edit': row.id }, 'Edit'))), 'No events yet.'));
  $('[data-new]').addEventListener('click', () => editEvent({}));
  $$('[data-edit]').forEach((button) => button.addEventListener('click', () => editEvent(rows.find((r) => r.id === button.dataset.edit))));
}

// The event's photos live in a Gallery album linked to it, so they are uploaded once.
function eventAlbumNote(item) {
  const box = h('div', { class: 'field-row wide album-note' }, h('span', { class: 'story-editor__label' }, 'Photos'));
  if (!item.id) {
    box.append(h('p', {}, 'Save the event first. Then you can make a photo album for it in Gallery, and the photos show on the event page.'));
    return box;
  }
  const text = h('p', {}, 'Looking for this event’s album…');
  const go = h('a', { class: 'btn btn--small', href: `#gallery:event-${item.id}` }, 'Make an album for this event');
  go.addEventListener('click', () => closeSheet());
  box.append(text, h('div', {}, go));
  db.from('albums').select('title, photos, status').eq('event_id', item.id).maybeSingle().then(({ data }) => {
    if (!data) { text.textContent = 'This event has no photo album yet. Make one and its photos show on the event page.'; return; }
    text.textContent = `Photos come from the album “${data.title}” (${data.photos.length} ${data.photos.length === 1 ? 'photo' : 'photos'}${data.status === 'published' ? '' : ', draft'}).`;
    go.textContent = 'Edit the album';
  });
  return box;
}

function editEvent(item) {
  const isNew = !item.id;
  const writeUp = storyEditor({ value: item.body ?? '', db, label: 'Full write-up for the event page (optional)', folder: 'events', placeholder: 'Tell people what to expect: the programme, who it is for, what to bring. Use the buttons above for headings, lists, quotes, links and photos.' });
  const linkHint = 'A full web address (https://…), an email (mailto:…) or a page on this site such as programmes.html#lacon.';
  const linkPattern = '(https?://.+|mailto:.+|[a-z0-9\\-]+\\.html(#[a-z0-9\\-]+)?)';
  const form = h('form', { class: 'form-grid form-grid--story', novalidate: true },
    field('Title', input('title', item.title, { required: true, minlength: 3, maxlength: 200 }), { wide: true }),
    field('Web address', input('slug', item.slug, { required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', maxlength: 120 }), { hint: 'Filled in from the title. The event page is events.html?event= followed by this.' }),
    field('Label', input('category', item.category, { maxlength: 60, placeholder: 'For example Fundraising' })),
    field('Starts', input('starts_at', toLocalInput(item.starts_at), { type: 'datetime-local' }), { hint: 'Leave empty if the date is not fixed yet.' }),
    field('Ends (optional)', input('ends_at', toLocalInput(item.ends_at), { type: 'datetime-local' })),
    field('Date text when there is no date', input('date_label', item.date_label, { maxlength: 60, placeholder: 'Date to be announced' })),
    field('Time text', input('time_label', item.time_label, { maxlength: 80, placeholder: 'For example 4pm, or 12 to 2pm' })),
    checkbox('is_ongoing', 'Regular activity: always show it as upcoming (for example the Saturday school)', item.is_ongoing),
    field('Venue', input('venue', item.venue, { maxlength: 200 }), { wide: true }),
    field('Short description', textarea('summary', item.summary, { rows: 3, maxlength: 600 }), { wide: true, hint: 'Shown on the event card and at the top of the event page.' }),
    field('Price or note', input('price_text', item.price_text, { maxlength: 80, placeholder: 'For example Tickets £50' }), { wide: true }),
    coverPhoto({ url: item.image_url, alt: item.image_alt, db, label: 'Event photo', folder: 'events', hint: 'Shown on the event card and at the top of the event page. Without one, a photo from a past NCL event is used. The description is read out to people who cannot see the photo.' }),
    writeUp.element,
    eventAlbumNote(item),
    item.gallery?.length > 0 && galleryField({ urls: item.gallery, db, label: 'Older event photos', hint: 'Shown only while the event has no album. New photos go in an album: see above.' }),
    field('Event website (optional)', input('event_site_url', item.event_site_url, { type: 'url', placeholder: 'https://', pattern: 'https://.+' }), { wide: true, hint: 'If this event has a website of its own (for example a gala site), put its address here. The event page will show a “Visit the event website” button.' }),
    field('Main button link', input('booking_url', item.booking_url, { pattern: linkPattern }), { hint: linkHint }),
    field('Main button text', input('booking_label', item.booking_label, { maxlength: 40, placeholder: 'Buy ticket' })),
    field('Second link (optional)', input('more_url', item.more_url, { pattern: linkPattern })),
    field('Second link text', input('more_label', item.more_label, { maxlength: 40 })),
    field('Status', select('status', item.status ?? 'draft', { draft: 'Draft (hidden)', published: 'Published' })),
    field('Order', input('sort_order', item.sort_order ?? 0, { type: 'number', min: 0, max: 999 }), { hint: 'Lower numbers show first among events without dates.' }),
    h('div', { class: 'form-actions wide' },
      h('button', { class: 'btn btn--primary', type: 'submit' }, isNew ? 'Save' : 'Save changes'),
      h('span', { class: 'spacer' }),
      !isNew && h('button', { class: 'btn btn--danger', type: 'button', 'data-delete': '' }, 'Delete'),
      statusBox()));

  const title = form.elements.title;
  const slug = form.elements.slug;
  let slugTouched = !isNew;
  slug.addEventListener('input', () => { slugTouched = true; });
  title.addEventListener('input', () => { if (!slugTouched) slug.value = slugify(title.value); });

  onSubmit(form, async (values) => {
    const row = {
      title: values.title, slug: values.slug, category: values.category,
      starts_at: fromLocalInput(values.starts_at), ends_at: fromLocalInput(values.ends_at),
      date_label: values.date_label, time_label: values.time_label, is_ongoing: values.is_ongoing,
      venue: values.venue, summary: values.summary, price_text: values.price_text,
      booking_url: values.booking_url || null, booking_label: values.booking_label,
      more_url: values.more_url || null, more_label: values.more_label,
      status: values.status, sort_order: Number(values.sort_order) || 0,
      image_url: values.image_url || null, image_alt: values.image_url ? (values.image_alt || '').trim() : '',
      event_site_url: values.event_site_url || null,
      ...(values.gallery === undefined ? {} : { gallery: values.gallery.split('\n').map((url) => url.trim()).filter((url) => /^https:\/\//.test(url)).slice(0, 24) }),
    };
    if (row.image_url && !/^https:\/\//.test(row.image_url)) throw new Error('The event photo address must start with https://');
    writeUp.sync();
    row.body = await cleanStory(tidyStory(form.elements.body.value));
    if (row.body.length > 100000) throw new Error('The write-up is too long.');
    const saved = isNew
      ? await run(db.from('events').insert(row).select('status'))
      : await run(db.from('events').update(row).eq('id', item.id).select('status'));
    if (!saved?.length) throw new Error('The event was not saved. Sign in again, then try once more.');
    closeSheet();
    reload();
    if (saved[0].status !== 'published') toast(isNew ? 'Event saved as a draft. It is hidden from the website.' : 'Event updated. It is a draft, so it is hidden from the website.');
    else toast(isNew ? 'Event published. It is now on the Events page.' : 'Event updated. The changes are live on the website.', { link: { href: `../events.html?event=${row.slug}`, label: 'View event page' } });
  });
  $('[data-delete]', form)?.addEventListener('click', async () => {
    if (!confirm(`Delete “${item.title}”? This cannot be undone.`)) return;
    try {
      const gone = await run(db.from('events').delete().eq('id', item.id).select('id'));
      if (!gone?.length) throw new Error('The event was not deleted. Sign in again, then try once more.');
      closeSheet();
      reload();
      toast(`“${item.title}” was deleted.`);
    } catch (error) {
      toast(friendly(error), { kind: 'error' });
    }
  });
  openSheet(h('h2', { id: 'sheet-title' }, isNew ? 'Add event' : 'Edit event'), h('p', { class: 'lede' }, 'Published events appear on the Events page and the homepage.'), form);
}

// --- Forms ------------------------------------------------------------------
// A small form builder, like Google Forms: questions are stored as JSON on the form; answers go to form_responses.
const FORM_STATUS = { draft: 'Draft (hidden)', published: 'Open (taking answers)', closed: 'Closed (shows that it is closed)' };
const FORM_STATUS_SHORT = { draft: 'Draft', published: 'Open', closed: 'Closed' };
const RESPONSE_STATUS = { new: 'New', read: 'Read', archived: 'Archived' };
const OPTION_TYPES = ['choice', 'checkboxes', 'dropdown'];
const HALF_TYPES = ['short', 'email', 'phone', 'number', 'date', 'dropdown', 'plan'];
const newQuestionId = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const formHref = (form) => (form.kind === 'membership' ? '../membership.html#register' : `../form.html?f=${form.slug}`);
const options = (...labels) => labels.map((label) => ({ value: label, label }));
const question = (type, label, extra = {}) => ({ id: newQuestionId(), type, label, required: false, width: 'full', ...extra });

const FORM_TEMPLATES = [
  { key: 'blank', label: 'Blank form', text: 'Start with one question and add your own.', make: () => ({ title: 'Untitled form', fields: [question('short', 'Your name', { required: true })] }) },
  { key: 'event', label: 'Event registration', text: 'Name, contact details, number of people and any needs.', make: () => ({
    title: 'Event registration', submit_label: 'Register', success_message: 'Thank you. Your place has been noted.',
    fields: [
      question('short', 'Full name', { required: true, width: 'half', autocomplete: 'name' }),
      question('email', 'Email', { required: true, width: 'half' }),
      question('phone', 'Phone', { width: 'half' }),
      question('number', 'How many people are coming, including you?', { required: true, width: 'half' }),
      question('paragraph', 'Access or dietary needs', { help: 'Tell us anything that helps us welcome you.' }),
      question('consent', 'I agree to NCL keeping my details to manage this event, as set out in the [privacy policy](privacy.html).', { required: true }),
    ] }) },
  { key: 'feedback', label: 'Feedback', text: 'A rating, what went well and what could be better.', make: () => ({
    title: 'Tell us what you thought', submit_label: 'Send feedback', success_message: 'Thank you for your feedback.',
    fields: [
      question('choice', 'Overall, how was it?', { required: true, options: options('Excellent', 'Good', 'Fair', 'Poor') }),
      question('paragraph', 'What did you enjoy?'),
      question('paragraph', 'What could we do better?'),
      question('short', 'Your name (optional)', { width: 'half' }),
    ] }) },
  { key: 'volunteer', label: 'Volunteer sign-up', text: 'Contact details, areas of interest and availability.', make: () => ({
    title: 'Volunteer with NCL', submit_label: 'Send', success_message: 'Thank you. We will be in touch.',
    fields: [
      question('short', 'Full name', { required: true, width: 'half', autocomplete: 'name' }),
      question('email', 'Email', { required: true, width: 'half' }),
      question('phone', 'Phone', { width: 'half' }),
      question('checkboxes', 'What would you like to help with?', { required: true, options: options('Events', 'Fundraising', 'Welfare support', 'Office and admin') }),
      question('checkboxes', 'When are you usually free?', { options: options('Weekdays', 'Evenings', 'Weekends') }),
      question('consent', 'I agree to NCL keeping my details to arrange volunteering, as set out in the [privacy policy](privacy.html).', { required: true }),
    ] }) },
];

async function renderForms() {
  const action = location.hash.split(':')[1] ?? '';
  const [forms, responses, livePages, draftPages] = await Promise.all([
    run(db.from('forms').select('*').order('kind', { ascending: false }).order('created_at', { ascending: false })),
    run(db.from('form_responses').select('form_id, status')),
    run(db.from('site_pages').select('path, title, regions')),
    run(db.from('site_drafts').select('path, title, regions')),
  ]);
  // Which website pages show each form (as a form section) or link to it. Drafts count too.
  const pagesWith = (form) => {
    const marks = [`data-form-embed="${form.slug}"`, `form.html?f=${form.slug}"`, `form?f=${form.slug}"`];
    const names = new Set();
    for (const row of [...livePages, ...draftPages]) {
      if (row.path === '_layout') continue;
      const html = Object.values(row.regions ?? {}).join(' ');
      if (marks.some((mark) => html.includes(mark))) names.add(BUILT_PAGES.find(([path]) => path === row.path)?.[1] ?? ((row.title || row.path).replace(/ \| Nigerian Community Leeds$/, '') || row.path));
    }
    return [...names];
  };
  // Editors work on their own forms; the membership form is the register, so only admins see it.
  const visible = forms.filter((form) => me.role === 'admin' || form.kind === 'custom');
  const target = visible.find((form) => form.id === action);
  if (target) return renderResponses(target);

  const counts = {};
  for (const row of responses) {
    const count = counts[row.form_id] ??= { all: 0, fresh: 0 };
    count.all += 1;
    if (row.status === 'new') count.fresh += 1;
  }
  render(
    pageHead('Forms', 'Make a form, share its link, and read the answers here. To put a form on a page, open the page in the website editor and choose Add section, then A form.', h('button', { class: 'btn btn--primary', type: 'button', 'data-new': '' }, 'New form')),
    dataTable(['Form', 'Answers', 'Status', ''], visible, (form) => {
      const count = counts[form.id] ?? { all: 0, fresh: 0 };
      const onPages = pagesWith(form);
      return h('tr', {},
        h('td', {}, h('span', { class: 'row-title' }, form.title), h('span', { class: 'row-sub' }, form.kind === 'membership' ? 'Membership registration on the Membership page' : `form.html?f=${form.slug}`),
          onPages.length > 0 && h('span', { class: 'row-sub' }, `On ${onPages.join(', ')}`)),
        h('td', {}, h('a', { href: `#forms:${form.id}` }, `${count.all} ${count.all === 1 ? 'answer' : 'answers'}`), count.fresh > 0 && h('span', { class: 'row-sub' }, `${count.fresh} new`)),
        h('td', {}, badge(form.status === 'closed' ? 'off' : form.status, FORM_STATUS_SHORT[form.status])),
        h('td', { class: 'actions' },
          h('a', { class: 'btn btn--small', href: `#forms:${form.id}` }, 'Answers'),
          form.status !== 'draft' && h('button', { class: 'btn btn--small', type: 'button', 'data-copy': form.id }, 'Copy link'),
          h('button', { class: 'btn btn--small', type: 'button', 'data-edit': form.id }, 'Edit')));
    }, 'No forms yet. Choose New form to make one.'));
  $('[data-new]').addEventListener('click', chooseTemplate);
  $$('[data-edit]').forEach((button) => button.addEventListener('click', () => editForm(visible.find((form) => form.id === button.dataset.edit))));
  $$('[data-copy]').forEach((button) => button.addEventListener('click', async () => {
    const form = visible.find((f) => f.id === button.dataset.copy);
    const url = new URL(formHref(form), location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied. Paste it into an email, a message or a page.');
    } catch {
      prompt('Copy this link:', url);
    }
  }));
}

function chooseTemplate() {
  const list = h('div', { class: 'template-list' }, FORM_TEMPLATES.map((template) => {
    const button = h('button', { class: 'template', type: 'button' }, h('strong', {}, template.label), h('span', {}, template.text));
    button.addEventListener('click', () => editForm({ status: 'draft', ...template.make() }));
    return button;
  }));
  openSheet(h('h2', { id: 'sheet-title' }, 'New form'), h('p', { class: 'lede' }, 'Start from a ready-made form or a blank one. You can change every question.'), list);
}

function editForm(item) {
  const isNew = !item.id;
  const membership = item.kind === 'membership';
  const fields = structuredClone(item.fields ?? []);
  const list = h('ol', { class: 'qb-list' });

  const form = h('form', { class: 'form-grid form-grid--story', novalidate: true },
    field('Form title', input('title', item.title, { required: true, minlength: 2, maxlength: 200 }), { wide: true }),
    field('Web address', input('slug', item.slug ?? slugify(item.title ?? ''), { required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', maxlength: 80, disabled: membership }),
      { hint: membership ? 'The membership form is always on the Membership page.' : 'The form will be at form.html?f= followed by this.' }),
    field('Status', select('status', item.status ?? 'draft', FORM_STATUS)),
    field('Introduction (optional)', textarea('description', item.description, { rows: 3, maxlength: 4000 }), { wide: true, hint: 'Shown above the questions.' }),
    field('Button text', input('submit_label', item.submit_label ?? 'Send', { required: true, maxlength: 40 })),
    field('Thank-you message', input('success_message', item.success_message ?? 'Thank you. Your answers have been sent.', { required: true, maxlength: 600 }), { hint: 'Shown after someone sends the form.' }),
    h('div', { class: 'wide qb' },
      h('h3', { class: 'qb__title' }, 'Questions'),
      membership && h('p', { class: 'qb__note' }, 'Questions marked “Register” fill in the member record, so they cannot be removed or changed in type. You can reword them, move them and add your own questions; extra answers are kept with the member.'),
      list,
      h('div', { class: 'qb__add' },
        h('button', { class: 'btn', type: 'button', 'data-add': 'short' }, icon('plus'), 'Add question'),
        h('button', { class: 'btn', type: 'button', 'data-add': 'heading' }, 'Add section heading'))),
    h('div', { class: 'form-actions wide' },
      h('button', { class: 'btn btn--primary', type: 'submit' }, isNew ? 'Save form' : 'Save changes'),
      !isNew && item.status !== 'draft' && h('a', { class: 'btn', href: formHref(item), target: '_blank', rel: 'noopener' }, 'View form'),
      h('span', { class: 'spacer' }),
      !isNew && !membership && h('button', { class: 'btn btn--danger', type: 'button', 'data-delete': '' }, 'Delete form'),
      statusBox()));

  function move(index, by) {
    const [moved] = fields.splice(index, 1);
    fields.splice(index + by, 0, moved);
    draw();
    $$('.qb-card', list)[index + by]?.querySelector('input')?.focus();
  }

  function card(q, index) {
    const locked = Boolean(q.locked);
    const typeSelect = h('select', { 'aria-label': 'Question type', disabled: locked },
      Object.entries(FIELD_TYPES).filter(([key]) => key !== 'plan' || q.type === 'plan').map(([key, label]) => h('option', { value: key }, label)));
    typeSelect.value = q.type;
    typeSelect.addEventListener('change', () => {
      q.type = typeSelect.value;
      if (OPTION_TYPES.includes(q.type) && !q.options?.length) q.options = options('Option 1', 'Option 2');
      draw();
    });
    const label = h('input', { value: q.label ?? '', required: true, maxlength: 300, placeholder: q.type === 'heading' ? 'Section title' : 'Question' });
    label.addEventListener('input', () => { q.label = label.value; });
    const help = h('input', { value: q.help ?? '', maxlength: 600 });
    help.addEventListener('input', () => { q.help = help.value; });

    let choices = null;
    if (OPTION_TYPES.includes(q.type)) {
      if (locked) {
        choices = h('p', { class: 'qb-card__fixed' }, 'Answers: ', (q.options ?? []).map((o) => o.label).join(', '));
      } else {
        const box = textarea('', (q.options ?? []).map((o) => o.label).join('\n'), { rows: 4, maxlength: 4000 });
        box.removeAttribute('name');
        box.addEventListener('input', () => {
          const seen = new Set();
          q.options = box.value.split('\n').map((line) => line.trim().slice(0, 200))
            .filter((line) => line && !seen.has(line.toLowerCase()) && seen.add(line.toLowerCase())).slice(0, 50)
            .map((line) => ({ value: line, label: line }));
        });
        choices = field('Answers, one per line', box);
      }
    } else if (q.type === 'plan') {
      choices = h('p', { class: 'qb-card__fixed' }, 'Lists the membership types from Settings.');
    }

    const required = h('input', { type: 'checkbox', disabled: locked || q.type === 'heading' });
    required.checked = Boolean(q.required);
    required.addEventListener('change', () => { q.required = required.checked; });
    let width = null;
    if (HALF_TYPES.includes(q.type)) {
      width = h('select', { 'aria-label': 'Width' }, h('option', { value: 'full' }, 'Full width'), h('option', { value: 'half' }, 'Half width'));
      width.value = q.width === 'half' ? 'half' : 'full';
      width.addEventListener('change', () => { q.width = width.value; });
    }

    const tool = (text, handler, attrs = {}) => {
      const button = h('button', { class: 'btn btn--small', type: 'button', ...attrs }, text);
      button.addEventListener('click', handler);
      return button;
    };
    return h('li', { class: `qb-card${q.type === 'heading' ? ' qb-card--heading' : ''}` },
      h('div', { class: 'qb-card__top' },
        h('span', { class: 'qb-card__num' }, q.type === 'heading' ? 'Section' : `Question ${fields.slice(0, index + 1).filter((f) => f.type !== 'heading').length}`),
        locked && h('span', { class: 'qb-card__lock' }, 'Register'),
        h('span', { class: 'spacer' }),
        typeSelect),
      field(q.type === 'heading' ? 'Section title' : 'Question', label, { wide: true }),
      field(q.type === 'heading' ? 'Text under the title (optional)' : 'Help text (optional)', help, { wide: true, hint: 'To add a link, type [words](https://…).' }),
      choices,
      h('div', { class: 'qb-card__foot' },
        q.type !== 'heading' && h('label', { class: 'checkbox-row' }, required, 'Required'),
        width,
        h('span', { class: 'spacer' }),
        tool('Up', () => move(index, -1), { disabled: index === 0, 'aria-label': `Move ${q.label || 'question'} up` }),
        tool('Down', () => move(index, 1), { disabled: index === fields.length - 1, 'aria-label': `Move ${q.label || 'question'} down` }),
        !locked && tool('Duplicate', () => {
          const copy = { ...structuredClone(q), id: newQuestionId() };
          delete copy.maps_to;
          fields.splice(index + 1, 0, copy);
          draw();
        }),
        !locked && tool('Delete', () => { fields.splice(index, 1); draw(); }, { class: 'btn btn--small btn--danger' })));
  }

  function draw() {
    list.replaceChildren(...fields.map(card));
    if (!fields.length) list.append(h('li', { class: 'empty' }, 'No questions yet. Choose Add question.'));
  }
  $$('[data-add]', form).forEach((button) => button.addEventListener('click', () => {
    const type = button.dataset.add;
    fields.push(question(type, ''));
    draw();
    $$('.qb-card', list).at(-1)?.querySelector('input:not([type])')?.focus();
  }));
  draw();

  const title = form.elements.title;
  const slug = form.elements.slug;
  let slugTouched = !isNew;
  slug.addEventListener('input', () => { slugTouched = true; });
  title.addEventListener('input', () => { if (!slugTouched) slug.value = slugify(title.value); });

  onSubmit(form, async (values) => {
    const clean = fields.map((q) => ({ ...q, label: (q.label ?? '').trim(), help: (q.help ?? '').trim() }));
    if (!clean.some((q) => q.type !== 'heading')) throw new Error('Add at least one question before saving.');
    const blank = clean.findIndex((q) => !q.label);
    if (blank >= 0) throw new Error(`Question ${blank + 1} has no wording. Fill it in or delete it.`);
    const noChoices = clean.find((q) => OPTION_TYPES.includes(q.type) && !q.options?.length);
    if (noChoices) throw new Error(`“${noChoices.label}” needs at least one answer to choose from.`);
    if (clean.length > 80) throw new Error('A form can have up to 80 questions.');
    for (const q of clean) {
      if (!OPTION_TYPES.includes(q.type)) delete q.options;
      if (!q.help) delete q.help;
      if (q.type === 'heading') delete q.required;
    }
    const row = {
      title: values.title, description: values.description, status: values.status,
      submit_label: values.submit_label, success_message: values.success_message, fields: clean,
      ...(membership ? {} : { slug: values.slug }),
    };
    const saved = isNew
      ? await run(db.from('forms').insert({ ...row, kind: 'custom' }).select('*'))
      : await run(db.from('forms').update(row).eq('id', item.id).select('*'));
    if (!saved?.length) throw new Error('The form was not saved. Sign in again, then try once more.');
    const after = saved[0];
    closeSheet();
    reload();
    if (after.status === 'draft') toast(isNew ? 'Form saved as a draft. Set it to Open when it is ready to share.' : 'Form updated. It is a draft, so it is hidden from the website.');
    else toast(after.status === 'closed' ? 'Form updated. It is closed, so it shows a closed notice.' : 'Form saved. It is open and taking answers.', { link: { href: formHref(after), label: 'View form' } });
  });
  $('[data-delete]', form)?.addEventListener('click', async () => {
    if (!confirm(`Delete “${item.title}” and all its answers? This cannot be undone.`)) return;
    try {
      const gone = await run(db.from('forms').delete().eq('id', item.id).select('id'));
      if (!gone?.length) throw new Error('The form was not deleted. Sign in again, then try once more.');
      closeSheet();
      location.hash = 'forms';
      reload();
      toast(`“${item.title}” was deleted.`);
    } catch (error) {
      toast(friendly(error), { kind: 'error' });
    }
  });
  openSheet(h('h2', { id: 'sheet-title' }, isNew ? 'New form' : 'Edit form'),
    h('p', { class: 'lede' }, membership ? 'This is the membership registration form on the Membership page.' : 'Add questions, then set the status to Open and share the link.'), form);
}

let responseFilter = { status: 'active', search: '' };

async function renderResponses(form) {
  const rows = await run(db.from('form_responses').select('*').eq('form_id', form.id).order('created_at', { ascending: false }));
  const questions = (form.fields ?? []).filter((q) => q.type !== 'heading');
  const firstTwo = questions.slice(0, 2);
  const textOf = (row) => questions.map((q) => answerText(q, row.answers?.[q.id])).join(' ').toLowerCase();
  const search = h('input', { type: 'search', name: 'search', placeholder: 'Search the answers', value: responseFilter.search });
  const status = select('status', responseFilter.status, { active: 'New and read', new: 'New', read: 'Read', archived: 'Archived', all: 'All' });
  const holder = h('div');
  const view = { mode: 'list' };

  const filtered = () => rows.filter((row) => {
    if (responseFilter.status === 'active' && row.status === 'archived') return false;
    if (!['active', 'all'].includes(responseFilter.status) && row.status !== responseFilter.status) return false;
    return !responseFilter.search || textOf(row).includes(responseFilter.search.toLowerCase());
  });

  const summary = () => {
    const countable = questions.filter((q) => [...OPTION_TYPES, 'consent', 'plan'].includes(q.type));
    if (!rows.length) return h('p', { class: 'empty' }, 'No answers yet.');
    if (!countable.length) return h('p', { class: 'empty' }, 'A summary appears for multiple-choice, checkbox, dropdown and tick-box questions. This form has none.');
    return h('div', { class: 'summary-list' }, countable.map((q) => {
      const tally = new Map();
      for (const row of rows) {
        const value = row.answers?.[q.id];
        const picked = Array.isArray(value) ? value : [value];
        for (const one of picked) {
          if (one === undefined || one === null || one === '') continue;
          const key = answerText(q, one);
          tally.set(key, (tally.get(key) ?? 0) + 1);
        }
      }
      const order = q.type === 'consent' ? ['Yes', 'No'] : (q.options ?? []).map((o) => o.label);
      const keys = [...new Set([...order, ...tally.keys()])];
      return h('section', { class: 'card summary' },
        h('h3', {}, q.label),
        h('ul', { class: 'summary__bars' }, keys.map((key) => {
          const n = tally.get(key) ?? 0;
          const bar = h('span', { class: 'summary__fill' });
          bar.style.width = `${Math.round((n / rows.length) * 100)}%`;
          return h('li', {}, h('span', { class: 'summary__label' }, key), h('span', { class: 'summary__track' }, bar), h('span', { class: 'summary__n' }, n));
        })));
    }));
  };

  const draw = () => {
    if (view.mode === 'summary') { holder.replaceChildren(summary()); return; }
    const shown = filtered();
    holder.replaceChildren(
      h('p', { class: 'row-sub', style: 'margin-bottom:0.5rem' }, `${shown.length} of ${rows.length} answers`),
      dataTable(['Received', ...firstTwo.map((q) => q.label), 'Status', ''], shown, (row) => h('tr', {},
        h('td', { class: 'num' }, formatDateTime(row.created_at)),
        ...firstTwo.map((q) => h('td', {}, h('span', { class: 'cell-clip' }, answerText(q, row.answers?.[q.id]) || '–'))),
        h('td', {}, badge(row.status === 'archived' ? 'off' : row.status, RESPONSE_STATUS[row.status])),
        h('td', { class: 'actions' }, h('button', { class: 'btn btn--small', type: 'button', 'data-open': row.id }, 'Open'))),
      rows.length ? 'No answers match.' : 'No answers yet. Share the form link to start collecting them.'));
    $$('[data-open]', holder).forEach((button) => button.addEventListener('click', () => openResponse(form, questions, rows.find((r) => r.id === button.dataset.open))));
  };

  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'View' },
    ...[['list', 'Answers'], ['summary', 'Summary']].map(([mode, text]) => {
      const button = h('button', { class: 'seg__btn', type: 'button', 'aria-pressed': String(mode === view.mode) }, text);
      button.addEventListener('click', () => {
        view.mode = mode;
        $$('.seg__btn', tabs).forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
        filters.hidden = mode !== 'list';
        draw();
      });
      return button;
    }));
  search.addEventListener('input', () => { responseFilter.search = search.value.trim(); draw(); });
  status.addEventListener('change', () => { responseFilter.status = status.value; draw(); });
  const exportButton = h('button', { class: 'btn', type: 'button' }, icon('download'), 'Download CSV');
  exportButton.addEventListener('click', () => {
    const shown = filtered();
    const header = ['Received', 'Status', ...questions.map((q) => q.label), 'Notes'];
    const body = shown.map((row) => [formatDateTime(row.created_at), RESPONSE_STATUS[row.status], ...questions.map((q) => answerText(q, row.answers?.[q.id])), row.notes]);
    saveCsv([header, ...body], `${form.slug}-answers`);
  });
  const filters = h('div', { class: 'toolbar' }, field('Search', search), field('Show', status));

  render(
    h('p', { class: 'crumb-back' }, h('a', { href: '#forms' }, '← All forms')),
    pageHead(form.title, `${rows.length} ${rows.length === 1 ? 'answer' : 'answers'}. ${FORM_STATUS[form.status]}.`, tabs, exportButton),
    filters,
    holder);
  draw();
}

function saveCsv(table, name) {
  const cell = (value) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@]/.test(text)) text = `'${text}`; // stop spreadsheet formulas
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = table.map((line) => line.map(cell).join(',')).join('\r\n');
  const link = h('a', { href: URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv' })), download: `${name}-${new Date().toISOString().slice(0, 10)}.csv` });
  link.click();
  URL.revokeObjectURL(link.href);
}

async function openResponse(form, questions, row) {
  // Opening a new answer marks it as read, like an email.
  if (row.status === 'new') {
    try {
      await run(db.from('form_responses').update({ status: 'read' }).eq('id', row.id));
      row.status = 'read';
      refreshCounts();
    } catch { /* stays new; the staff member can change it below */ }
  }
  const sheetForm = h('form', { class: 'form-grid', novalidate: true },
    field('Status', select('status', row.status, RESPONSE_STATUS)),
    field('Notes (staff only)', textarea('notes', row.notes, { rows: 3, maxlength: 4000 }), { wide: true }),
    h('div', { class: 'form-actions wide' },
      h('button', { class: 'btn btn--primary', type: 'submit' }, 'Save'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn--danger', type: 'button', 'data-delete': '' }, 'Delete answer'),
      statusBox()));
  onSubmit(sheetForm, async (values) => {
    const saved = await run(db.from('form_responses').update({ status: values.status, notes: values.notes }).eq('id', row.id).select('id'));
    if (!saved?.length) throw new Error('Not saved. Sign in again, then try once more.');
    closeSheet();
    reload();
    toast('Answer updated.');
  });
  $('[data-delete]', sheetForm).addEventListener('click', async () => {
    if (!confirm('Delete this answer? This cannot be undone.')) return;
    try {
      await run(db.from('form_responses').delete().eq('id', row.id));
      closeSheet();
      reload();
      toast('Answer deleted.');
    } catch (error) {
      toast(friendly(error), { kind: 'error' });
    }
  });
  const answerValue = (q) => {
    const text = answerText(q, row.answers?.[q.id]);
    if (!text) return '–';
    if (q.type === 'email') return h('a', { href: `mailto:${text}` }, text);
    if (q.type === 'phone') return h('a', { href: `tel:${text.replace(/\s/g, '')}` }, text);
    return text;
  };
  openSheet(
    h('h2', { id: 'sheet-title' }, form.title),
    h('p', { class: 'lede' }, `Received ${formatDateTime(row.created_at)}`, row.member_id && ' · ', row.member_id && h('a', { href: '#members' }, 'Added to the member register')),
    h('dl', { class: 'detail-list detail-list--answers' }, questions.map((q) => h('div', {}, h('dt', {}, q.label), h('dd', {}, answerValue(q))))),
    sheetForm);
}

// --- Gallery ----------------------------------------------------------------
// Albums of photos. The website Gallery groups published albums by year; an album can belong to one event.
async function renderGallery() {
  const action = location.hash.split(':')[1] ?? '';
  const [albums, events] = await Promise.all([
    run(db.from('albums').select('*').order('album_date', { ascending: false }).order('created_at', { ascending: false })),
    run(db.from('events').select('id, title, slug, starts_at').order('starts_at', { ascending: false, nullsFirst: false })),
  ]);
  const years = [...new Set(albums.map((album) => album.album_date.slice(0, 4)))];
  render(
    pageHead('Gallery', 'Photo albums, shown on the Gallery page by year. Link an album to an event to show its photos on the event page too.',
      h('a', { class: 'btn', href: '../gallery.html', target: '_blank', rel: 'noopener' }, 'View gallery'),
      h('button', { class: 'btn btn--primary', type: 'button', 'data-new': '' }, 'New album')),
    albums.length
      ? h('div', {}, years.map((year) => h('section', { class: 'album-year' },
        h('h2', { class: 'album-year__title' }, year),
        h('ul', { class: 'album-tiles' }, albums.filter((album) => album.album_date.startsWith(year)).map((album) => {
          const event = events.find((e) => e.id === album.event_id);
          const cover = album.cover_url || album.photos[0];
          return h('li', {}, h('button', { class: 'album-tile', type: 'button', 'data-edit': album.id },
            cover ? h('img', { src: cover, alt: '', loading: 'lazy' }) : h('span', { class: 'album-tile__empty' }, 'No photos yet'),
            h('span', { class: 'album-tile__text' },
              h('strong', {}, album.title),
              h('span', {}, `${album.photos.length} ${album.photos.length === 1 ? 'photo' : 'photos'} · ${formatDate(album.album_date)}`),
              event && h('span', {}, `Event: ${event.title}`)),
            badge(album.status, album.status === 'published' ? 'Published' : 'Draft')));
        })))))
      : h('div', { class: 'table-wrap' }, h('p', { class: 'empty' }, h('strong', {}, 'No albums yet'), 'Choose New album, add photos, and publish it to show it in the Gallery.')));
  $('[data-new]').addEventListener('click', () => editAlbum({}, albums, events));
  $$('[data-edit]').forEach((button) => button.addEventListener('click', () => editAlbum(albums.find((a) => a.id === button.dataset.edit), albums, events)));
  // #gallery:event-<id> comes from the event editor: open the event's album, or a new one for it.
  if (action.startsWith('event-')) {
    const eventId = action.slice(6);
    const event = events.find((e) => e.id === eventId);
    history.replaceState(null, '', '#gallery');
    if (event) editAlbum(albums.find((a) => a.event_id === eventId) ?? { event_id: eventId, title: event.title, album_date: event.starts_at?.slice(0, 10) }, albums, events);
  }
}

function editAlbum(item, albums, events) {
  const isNew = !item.id;
  const taken = new Set(albums.filter((a) => a.event_id && a.id !== item.id).map((a) => a.event_id));
  const eventChoices = { '': 'No event', ...Object.fromEntries(events.filter((e) => !taken.has(e.id)).map((e) => [e.id, `${e.title}${e.starts_at ? ` (${formatDate(e.starts_at)})` : ''}`])) };
  const photos = galleryField({ urls: item.photos ?? [], db, folder: 'albums', max: 500, label: 'Photos',
    hint: 'Up to 500 photos. The first photo is the album cover: drag a photo to the front to change it.' });
  const form = h('form', { class: 'form-grid form-grid--story', novalidate: true },
    field('Album title', input('title', item.title, { required: true, minlength: 2, maxlength: 200 }), { wide: true }),
    field('Web address', input('slug', item.slug ?? slugify(item.title ?? ''), { required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', maxlength: 120 }), { hint: 'The album will be at gallery.html?album= followed by this.' }),
    field('Date', input('album_date', item.album_date ?? new Date().toISOString().slice(0, 10), { type: 'date', required: true }), { hint: 'The Gallery puts the album under this year.' }),
    field('Event (optional)', select('event_id', item.event_id ?? '', eventChoices), { wide: true, hint: 'The album’s photos show on that event’s page, and the album links back to the event.' }),
    field('Description (optional)', textarea('description', item.description, { rows: 3, maxlength: 2000 }), { wide: true }),
    photos,
    field('Status', select('status', item.status ?? 'draft', { draft: 'Draft (hidden)', published: 'Published' })),
    h('div', { class: 'form-actions wide' },
      h('button', { class: 'btn btn--primary', type: 'submit' }, isNew ? 'Save album' : 'Save changes'),
      !isNew && item.status === 'published' && h('a', { class: 'btn', href: `../gallery.html?album=${item.slug}`, target: '_blank', rel: 'noopener' }, 'View album'),
      h('span', { class: 'spacer' }),
      !isNew && h('button', { class: 'btn btn--danger', type: 'button', 'data-delete': '' }, 'Delete album'),
      statusBox()));

  const title = form.elements.title;
  const slug = form.elements.slug;
  let slugTouched = !isNew;
  slug.addEventListener('input', () => { slugTouched = true; });
  title.addEventListener('input', () => { if (!slugTouched) slug.value = slugify(title.value); });
  // Picking an event fills in an empty title and the event's date.
  form.elements.event_id.addEventListener('change', () => {
    const event = events.find((e) => e.id === form.elements.event_id.value);
    if (!event) return;
    if (!title.value.trim()) { title.value = event.title; if (!slugTouched) slug.value = slugify(event.title); }
    if (event.starts_at && isNew) form.elements.album_date.value = event.starts_at.slice(0, 10);
  });

  onSubmit(form, async (values) => {
    const list = values.gallery.split('\n').map((url) => url.trim()).filter((url) => /^https:\/\//.test(url)).slice(0, 500);
    if (values.status === 'published' && !list.length) throw new Error('Add at least one photo before publishing the album.');
    const row = {
      title: values.title, slug: values.slug, album_date: values.album_date, description: values.description,
      event_id: values.event_id || null, status: values.status, photos: list, cover_url: list[0] ?? null,
    };
    const saved = isNew
      ? await run(db.from('albums').insert(row).select('slug, status'))
      : await run(db.from('albums').update(row).eq('id', item.id).select('slug, status'));
    if (!saved?.length) throw new Error('The album was not saved. Sign in again, then try once more.');
    closeSheet();
    reload();
    if (saved[0].status !== 'published') toast(isNew ? 'Album saved as a draft. It is hidden from the website.' : 'Album updated. It is a draft, so it is hidden from the website.');
    else toast(isNew ? 'Album published. It is now in the Gallery.' : 'Album updated. The changes are live on the website.', { link: { href: `../gallery.html?album=${saved[0].slug}`, label: 'View album' } });
  });
  $('[data-delete]', form)?.addEventListener('click', async () => {
    if (!confirm(`Delete the album “${item.title}”? The photos stay in storage, but the album is removed from the website.`)) return;
    try {
      const gone = await run(db.from('albums').delete().eq('id', item.id).select('id'));
      if (!gone?.length) throw new Error('The album was not deleted. Sign in again, then try once more.');
      closeSheet();
      reload();
      toast(`“${item.title}” was deleted.`);
    } catch (error) {
      toast(friendly(error), { kind: 'error' });
    }
  });
  openSheet(h('h2', { id: 'sheet-title' }, isNew ? 'New album' : 'Edit album'), h('p', { class: 'lede' }, 'Published albums appear on the Gallery page under their year.'), form);
}

// --- Members ----------------------------------------------------------------
let memberFilter = { status: 'all', search: '' };

const labelOf = (list, value) => list.find((item) => item.value === value)?.label ?? value;
const familyText = (people) => (people ?? []).map((person) => `${person.name} (${labelOf(FAMILY_RELATIONSHIPS, person.relationship)}, ${labelOf(FAMILY_AGES, person.age_range)})`).join('; ');

async function renderMembers() {
  const [members, plans] = await Promise.all([
    run(db.from('members').select('*, membership_plans (name, amount_pence)').order('created_at', { ascending: false })),
    run(db.from('membership_plans').select('*').order('sort_order')),
  ]);
  const search = h('input', { type: 'search', name: 'search', placeholder: 'Name, email, postcode or number', value: memberFilter.search });
  const status = select('status', memberFilter.status, { all: 'All', active: 'Active', pending: 'Awaiting payment', lapsed: 'Lapsed', cancelled: 'Cancelled' });
  const tableHolder = h('div');

  const filtered = () => members.filter((m) => {
    const s = effectiveStatus(m);
    if (memberFilter.status !== 'all' && s !== memberFilter.status) return false;
    const q = memberFilter.search.toLowerCase();
    return !q || [m.first_name, m.last_name, m.email, m.postcode, m.reference, ...(m.family_members ?? []).map((person) => person.name)].join(' ').toLowerCase().includes(q);
  });

  const draw = () => {
    const rows = filtered();
    tableHolder.replaceChildren(
      h('p', { class: 'row-sub', style: 'margin-bottom:0.5rem' }, `${rows.length} of ${members.length} members`),
      dataTable(['Member', 'Number', 'Type', 'Status', 'Paid until', ''], rows, (m) => h('tr', {},
        h('td', {}, h('span', { class: 'row-title' }, `${m.first_name} ${m.last_name}`), h('span', { class: 'row-sub' }, m.email)),
        h('td', { class: 'num' }, m.reference),
        h('td', {}, m.membership_plans?.name ?? m.plan_id, m.family_members?.length ? h('span', { class: 'row-sub' }, `${m.family_members.length + 1} people`) : null),
        h('td', {}, badge(effectiveStatus(m), STATUS_LABELS[effectiveStatus(m)])),
        h('td', { class: 'num' }, m.expires_on ? formatDate(m.expires_on) : ''),
        h('td', { class: 'actions' }, h('button', { class: 'btn btn--small', type: 'button', 'data-open': m.id }, 'Open'))), 'No members match.'));
    $$('[data-open]', tableHolder).forEach((button) => button.addEventListener('click', () => openMember(members.find((m) => m.id === button.dataset.open), plans)));
  };

  search.addEventListener('input', () => { memberFilter.search = search.value.trim(); draw(); });
  status.addEventListener('change', () => { memberFilter.status = status.value; draw(); });
  const exportButton = h('button', { class: 'btn', type: 'button' }, 'Download CSV');
  exportButton.addEventListener('click', () => downloadCsv(filtered()));

  render(
    pageHead('Members', 'The membership register. Keep it up to date and handle it in line with the privacy policy.', exportButton),
    h('div', { class: 'toolbar' }, field('Search', search), field('Status', status)),
    tableHolder);
  draw();
}

function downloadCsv(rows) {
  const columns = ['reference', 'first_name', 'last_name', 'email', 'phone', 'gender', 'age_range', 'occupation', 'address_line1', 'address_line2', 'city', 'postcode', 'plan_id', 'family_members', 'connection', 'consent_updates', 'status', 'joined_on', 'expires_on', 'created_at'];
  const cell = (value) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@]/.test(text)) text = `'${text}`; // stop spreadsheet formulas
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = [columns.join(','), ...rows.map((row) => columns.map((c) => cell(c === 'status' ? effectiveStatus(row) : c === 'family_members' ? familyText(row[c]) : row[c])).join(','))].join('\r\n');
  const link = h('a', { href: URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv' })), download: `ncl-members-${new Date().toISOString().slice(0, 10)}.csv` });
  link.click();
  URL.revokeObjectURL(link.href);
}

async function openMember(member, plans) {
  const payments = await run(db.from('payments').select('*').eq('member_id', member.id).order('created_at', { ascending: false }));
  const planOptions = Object.fromEntries(plans.map((p) => [p.id, p.name]));

  const form = h('form', { class: 'form-grid', novalidate: true },
    field('First name', input('first_name', member.first_name, { required: true, maxlength: 80 })),
    field('Last name', input('last_name', member.last_name, { required: true, maxlength: 80 })),
    field('Email', input('email', member.email, { type: 'email', required: true })),
    field('Phone', input('phone', member.phone, { maxlength: 30 })),
    field('Gender', select('gender', member.gender, GENDERS)),
    field('Age range', select('age_range', member.age_range, Object.fromEntries(AGES.map((a) => [a, a])))),
    field('Occupation', input('occupation', member.occupation, { maxlength: 120 }), { wide: true }),
    field('Address', input('address_line1', member.address_line1, { required: true, maxlength: 160 }), { wide: true }),
    field('Address line 2', input('address_line2', member.address_line2, { maxlength: 160 }), { wide: true }),
    field('Town or city', input('city', member.city, { required: true, maxlength: 80 })),
    field('Postcode', input('postcode', member.postcode, { required: true, maxlength: 10 })),
    field('Membership type', select('plan_id', member.plan_id, planOptions)),
    field('Connection to Nigeria', select('connection', member.connection, CONNECTIONS)),
    field('Status', select('status', member.status, { pending: 'Awaiting payment', active: 'Active', lapsed: 'Lapsed', cancelled: 'Cancelled' })),
    field('Paid until', input('expires_on', member.expires_on, { type: 'date' }), { hint: 'Set automatically when a payment is confirmed.' }),
    checkbox('consent_updates', 'Wants news and updates by email', member.consent_updates),
    field('Notes (staff only)', textarea('admin_notes', member.admin_notes, { rows: 3, maxlength: 4000 }), { wide: true }),
    member.family_members?.length > 0 && h('div', { class: 'wide extra-answers' },
      h('h3', {}, `Family members (${member.family_members.length})`),
      h('dl', { class: 'detail-list' }, member.family_members.map((person) =>
        h('div', {}, h('dt', {}, person.name), h('dd', {}, `${labelOf(FAMILY_RELATIONSHIPS, person.relationship)}, ${labelOf(FAMILY_AGES, person.age_range)}`))))),
    Object.keys(member.extra_answers ?? {}).length > 0 && h('div', { class: 'wide extra-answers' },
      h('h3', {}, 'Other answers from the registration form'),
      h('dl', { class: 'detail-list' }, Object.entries(member.extra_answers).map(([question, answer]) =>
        h('div', {}, h('dt', {}, question), h('dd', {}, Array.isArray(answer) ? answer.join(', ') || '–' : typeof answer === 'boolean' ? (answer ? 'Yes' : 'No') : String(answer || '–')))))),
    h('div', { class: 'form-actions wide' },
      h('button', { class: 'btn btn--primary', type: 'submit' }, 'Save changes'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn--danger', type: 'button', 'data-delete': '' }, 'Delete member'),
      statusBox()));

  onSubmit(form, async (values) => {
    await run(db.from('members').update({ ...values, email: values.email.toLowerCase(), postcode: values.postcode.toUpperCase(), expires_on: values.expires_on || null }).eq('id', member.id));
    reload();
    return 'Saved.';
  });
  $('[data-delete]', form).addEventListener('click', async () => {
    if (!confirm(`Delete ${member.first_name} ${member.last_name} and their payment records? This cannot be undone.`)) return;
    await run(db.from('members').delete().eq('id', member.id));
    closeSheet();
    reload();
  });

  const plan = plans.find((p) => p.id === member.plan_id);
  const payForm = h('form', { class: 'form-grid', novalidate: true },
    field('Amount (£)', input('amount', plan?.amount_pence ? (plan.amount_pence / 100).toFixed(2) : '', { required: true, inputmode: 'decimal', pattern: '£?[0-9]+(\\.[0-9]{1,2})?' })),
    field('Paid on', input('paid_on', new Date().toISOString().slice(0, 10), { type: 'date', required: true })),
    field('Method', select('method', 'bank_transfer', METHOD_LABELS)),
    field('Bank reference (optional)', input('reference', member.reference, { maxlength: 120 })),
    h('div', { class: 'form-actions wide' }, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Record confirmed payment'), statusBox()));
  onSubmit(payForm, async (values) => {
    await run(db.from('payments').insert({
      member_id: member.id, plan_id: member.plan_id, amount_pence: poundsToPence(values.amount), method: values.method,
      status: 'confirmed', paid_on: values.paid_on, reference: values.reference, recorded_by: me.user_id,
    }));
    closeSheet();
    reload();
  });

  openSheet(
    h('h2', { id: 'sheet-title' }, `${member.first_name} ${member.last_name}`),
    h('p', { class: 'lede' }, `${member.reference} · registered ${formatDate(member.created_at)} · `, badge(effectiveStatus(member), STATUS_LABELS[effectiveStatus(member)])),
    form,
    h('h3', { class: 'section-title' }, 'Payments'),
    dataTable(['Date', 'Method', 'Amount', 'Covers', 'Status'], payments, (p) => h('tr', {},
      h('td', { class: 'num' }, formatDate(p.paid_on || p.created_at)),
      h('td', {}, METHOD_LABELS[p.method]),
      h('td', { class: 'num' }, money(p.amount_pence)),
      h('td', { class: 'num' }, p.period_end ? `${formatDate(p.period_start)} to ${formatDate(p.period_end)}` : ''),
      h('td', {}, badge(p.status, PAYMENT_STATUS[p.status]))), 'No payments yet.'),
    h('h3', { class: 'section-title' }, 'Record a payment'),
    h('p', { class: 'lede' }, 'For money received by bank transfer, standing order or cash. Recording it makes the membership active and extends it by a year.'),
    payForm);
}

// --- Payments ---------------------------------------------------------------
let paymentView = 'check';

async function renderPayments() {
  let query = db.from('payments').select('*, members (first_name, last_name, reference, email, plan_id, membership_plans (amount_pence))').order('created_at', { ascending: false }).limit(300);
  if (paymentView === 'check') query = query.eq('status', 'pending').neq('method', 'card');
  const rows = await run(query);
  const view = select('view', paymentView, { check: 'To check', all: 'All payments' });
  view.addEventListener('change', () => { paymentView = view.value; route(); });

  render(
    pageHead('Payments', 'Members who say they have paid by bank are listed under “To check”. Match them against the bank statement, then confirm.'),
    h('div', { class: 'toolbar' }, field('Show', view)),
    dataTable(['Member', 'Method', 'Paid on', 'Amount', 'Reference', 'Status', ''], rows, (p) => h('tr', {},
      h('td', {}, h('span', { class: 'row-title' }, `${p.members?.first_name ?? ''} ${p.members?.last_name ?? ''}`), h('span', { class: 'row-sub' }, p.members?.email)),
      h('td', {}, METHOD_LABELS[p.method], p.note && h('span', { class: 'row-sub' }, p.note)),
      h('td', { class: 'num' }, formatDate(p.paid_on || p.created_at)),
      h('td', { class: 'num' }, p.amount_pence ? money(p.amount_pence) : ''),
      h('td', { class: 'num' }, p.reference),
      h('td', {}, badge(p.status, PAYMENT_STATUS[p.status])),
      h('td', { class: 'actions' }, p.status === 'pending' && p.method !== 'card' && [
        h('button', { class: 'btn btn--small btn--primary', type: 'button', 'data-confirm': p.id }, 'Confirm'),
        h('button', { class: 'btn btn--small btn--danger', type: 'button', 'data-reject': p.id }, 'Not received'),
      ])), paymentView === 'check' ? 'Nothing to check. All bank payments are up to date.' : 'No payments yet.'));

  $$('[data-confirm]').forEach((button) => button.addEventListener('click', () => confirmPayment(rows.find((p) => p.id === button.dataset.confirm))));
  $$('[data-reject]').forEach((button) => button.addEventListener('click', async () => {
    if (!confirm('Mark this payment as not received? The member will see it as failed.')) return;
    await run(db.from('payments').update({ status: 'failed', recorded_by: me.user_id }).eq('id', button.dataset.reject));
    reload();
  }));
}

function confirmPayment(payment) {
  const planAmount = payment.members?.membership_plans?.amount_pence ?? 0;
  const amount = payment.amount_pence || planAmount;
  const form = h('form', { class: 'form-grid', novalidate: true },
    field('Amount received (£)', input('amount', amount ? (amount / 100).toFixed(2) : '', { required: true, inputmode: 'decimal', pattern: '£?[0-9]+(\\.[0-9]{1,2})?' })),
    field('Date received', input('paid_on', payment.paid_on, { type: 'date', required: true })),
    field('Bank reference', input('reference', payment.reference, { maxlength: 120 }), { wide: true }),
    h('div', { class: 'form-actions wide' }, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Confirm payment'), statusBox()));
  onSubmit(form, async (values) => {
    await run(db.from('payments').update({ status: 'confirmed', amount_pence: poundsToPence(values.amount), paid_on: values.paid_on, reference: values.reference, recorded_by: me.user_id }).eq('id', payment.id));
    closeSheet();
    reload();
  });
  openSheet(
    h('h2', { id: 'sheet-title' }, 'Confirm payment'),
    h('p', { class: 'lede' }, `${payment.members?.first_name} ${payment.members?.last_name} (${payment.members?.reference}) says they paid by ${METHOD_LABELS[payment.method].toLowerCase()}. Confirming makes their membership active and extends it by a year.`),
    form);
}

// --- Welfare ----------------------------------------------------------------
let welfareView = 'open';

async function renderWelfare() {
  let query = db.from('welfare_enquiries').select('*').order('created_at', { ascending: false }).limit(300);
  if (welfareView === 'open') query = query.neq('status', 'closed');
  const rows = await run(query);
  const view = select('view', welfareView, { open: 'Open', all: 'All' });
  view.addEventListener('change', () => { welfareView = view.value; route(); });
  render(
    pageHead('Welfare enquiries', 'Private: only the welfare team and admins can see these.'),
    h('div', { class: 'toolbar' }, field('Show', view)),
    dataTable(['Received', 'From', 'Topic', 'Status', ''], rows, (row) => h('tr', {},
      h('td', { class: 'num' }, formatDateTime(row.created_at)),
      h('td', {}, h('span', { class: 'row-title' }, row.name), h('span', { class: 'row-sub' }, row.email || row.phone)),
      h('td', {}, TOPICS[row.topic]),
      h('td', {}, badge(row.status, { new: 'New', in_progress: 'In progress', closed: 'Closed' }[row.status])),
      h('td', { class: 'actions' }, h('button', { class: 'btn btn--small', type: 'button', 'data-open': row.id }, 'Open'))), 'No open enquiries.'));
  $$('[data-open]').forEach((button) => button.addEventListener('click', () => openWelfare(rows.find((r) => r.id === button.dataset.open))));
}

function openWelfare(row) {
  const contactWay = { email: 'Email', phone: 'Phone call', text: 'Text message' }[row.preferred_contact];
  const form = h('form', { class: 'form-grid', novalidate: true },
    field('Status', select('status', row.status, { new: 'New', in_progress: 'In progress', closed: 'Closed' })),
    field('Notes (welfare team only)', textarea('staff_notes', row.staff_notes, { rows: 6, maxlength: 8000 }), { wide: true, hint: 'Record what was done and any follow-up. Keep it factual.' }),
    h('div', { class: 'form-actions wide' }, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Save'), h('span', { class: 'spacer' }),
      me.role === 'admin' && h('button', { class: 'btn btn--danger', type: 'button', 'data-delete': '' }, 'Delete'), statusBox()));
  onSubmit(form, async (values) => {
    await run(db.from('welfare_enquiries').update({ status: values.status, staff_notes: values.staff_notes, assigned_to: row.assigned_to ?? me.user_id }).eq('id', row.id));
    reload();
    return 'Saved.';
  });
  $('[data-delete]', form)?.addEventListener('click', async () => {
    if (!confirm('Delete this enquiry? This cannot be undone.')) return;
    await run(db.from('welfare_enquiries').delete().eq('id', row.id));
    closeSheet();
    reload();
  });
  openSheet(
    h('h2', { id: 'sheet-title' }, TOPICS[row.topic]),
    h('p', { class: 'lede' }, `Received ${formatDateTime(row.created_at)}`),
    h('dl', { class: 'detail-list' },
      h('div', {}, h('dt', {}, 'Name'), h('dd', {}, row.name)),
      h('div', {}, h('dt', {}, 'Contact by'), h('dd', {}, contactWay)),
      h('div', {}, h('dt', {}, 'Email'), h('dd', {}, row.email ? h('a', { href: `mailto:${row.email}` }, row.email) : '–')),
      h('div', {}, h('dt', {}, 'Phone'), h('dd', {}, row.phone ? h('a', { href: `tel:${row.phone.replace(/\s/g, '')}` }, row.phone) : '–'))),
    h('div', { class: 'message-box' }, row.message),
    form);
}

// --- Messages ---------------------------------------------------------------
async function renderMessages() {
  const rows = await run(db.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(300));
  render(
    pageHead('Messages', 'Sent from the contact form.'),
    dataTable(['Received', 'From', 'Subject', 'Status', ''], rows, (row) => h('tr', {},
      h('td', { class: 'num' }, formatDateTime(row.created_at)),
      h('td', {}, h('span', { class: 'row-title' }, row.name), h('span', { class: 'row-sub' }, row.email)),
      h('td', {}, row.subject || row.message.slice(0, 60)),
      h('td', {}, badge(row.status, { new: 'New', replied: 'Replied', closed: 'Closed' }[row.status])),
      h('td', { class: 'actions' }, h('button', { class: 'btn btn--small', type: 'button', 'data-open': row.id }, 'Open'))), 'No messages yet.'));
  $$('[data-open]').forEach((button) => button.addEventListener('click', () => openMessage(rows.find((r) => r.id === button.dataset.open))));
}

function openMessage(row) {
  const form = h('form', { class: 'form-grid', novalidate: true },
    field('Status', select('status', row.status, { new: 'New', replied: 'Replied', closed: 'Closed' })),
    h('div', { class: 'form-actions wide' },
      h('a', { class: 'btn', href: `mailto:${row.email}?subject=${encodeURIComponent(`Re: ${row.subject || 'your message to NCL'}`)}` }, 'Reply by email'),
      h('button', { class: 'btn btn--primary', type: 'submit' }, 'Save'), h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn--danger', type: 'button', 'data-delete': '' }, 'Delete'), statusBox()));
  onSubmit(form, async (values) => {
    await run(db.from('contact_messages').update({ status: values.status }).eq('id', row.id));
    reload();
    return 'Saved.';
  });
  $('[data-delete]', form).addEventListener('click', async () => {
    if (!confirm('Delete this message?')) return;
    await run(db.from('contact_messages').delete().eq('id', row.id));
    closeSheet();
    reload();
  });
  openSheet(h('h2', { id: 'sheet-title' }, row.subject || 'Message'), h('p', { class: 'lede' }, `${row.name} · ${row.email} · ${formatDateTime(row.created_at)}`), h('div', { class: 'message-box' }, row.message), form);
}

// --- Settings ---------------------------------------------------------------
const SETTING_GROUPS = [
  ['Notice at the top of every page', ['announcement']],
  ['Bank details for membership dues', ['bank_account_name', 'bank_name', 'bank_sort_code', 'bank_account_number']],
  ['Card payments', ['card_payments_enabled']],
  ['WhatsApp and social media', ['whatsapp_number', 'whatsapp_group_url', 'facebook_url', 'instagram_url', 'x_url', 'youtube_url', 'tiktok_url', 'linkedin_url']],
  ['Welfare', ['welfare_email']],
];

async function renderSettings() {
  const [settings, plans] = await Promise.all([run(db.from('settings').select('*')), run(db.from('membership_plans').select('*').order('sort_order'))]);
  const byKey = Object.fromEntries(settings.map((s) => [s.key, s]));

  const plansForm = h('form', { novalidate: true },
    dataTable(['Type', 'Dues (£)', 'Months', 'Asks for family', 'Offered'], plans, (p) => {
      const active = h('input', { type: 'checkbox', name: `active_${p.id}` });
      active.checked = p.is_active;
      const family = h('input', { type: 'checkbox', name: `family_${p.id}`, 'aria-label': `${p.name}: ask for the other people in the family` });
      family.checked = p.covers_family;
      return h('tr', {},
        h('td', {}, h('input', { name: `name_${p.id}`, value: p.name, required: true, maxlength: 60, 'aria-label': `${p.id} name` })),
        h('td', {}, h('input', { name: `amount_${p.id}`, value: p.amount_pence ? (p.amount_pence / 100).toFixed(2) : '', inputmode: 'decimal', pattern: '£?[0-9]*(\\.[0-9]{1,2})?', placeholder: 'Not set', 'aria-label': `${p.name} dues in pounds` })),
        h('td', {}, h('input', { name: `months_${p.id}`, value: p.period_months, type: 'number', min: 1, max: 60, required: true, 'aria-label': `${p.name} months` })),
        h('td', {}, family),
        h('td', {}, active));
    }),
    h('div', { class: 'form-actions' }, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Save membership dues'), statusBox()));
  onSubmit(plansForm, async (values) => {
    for (const plan of plans) {
      await run(db.from('membership_plans').update({
        name: values[`name_${plan.id}`], amount_pence: values[`amount_${plan.id}`] ? poundsToPence(values[`amount_${plan.id}`]) : 0,
        period_months: Number(values[`months_${plan.id}`]), is_active: values[`active_${plan.id}`], covers_family: values[`family_${plan.id}`],
      }).eq('id', plan.id));
    }
    return 'Dues saved. They now show on the membership page.';
  });

  const settingsForm = h('form', { novalidate: true },
    SETTING_GROUPS.map(([title, keys]) => h('div', { class: 'card' }, h('h2', {}, title), h('div', { class: 'form-grid' },
      keys.filter((key) => byKey[key]).map((key) => {
        const s = byKey[key];
        if (key === 'card_payments_enabled') {
          return field(s.label.replace(/ \(true or false\)/, ''), select(key, s.value, { false: 'Off: bank transfer only', true: 'On: offer card payments too' }), { wide: true, hint: 'Only switch on once the Stripe keys are set up on the server.' });
        }
        const attrs = key.endsWith('_url') ? { type: 'url', placeholder: 'https://' } : key === 'whatsapp_number' ? { inputmode: 'numeric', pattern: '[0-9]{8,15}' } : {};
        return field(s.label, input(key, s.value, { maxlength: 2000, ...attrs }), { wide: key === 'announcement' });
      })))),
    h('div', { class: 'form-actions' }, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Save settings'), statusBox()));
  onSubmit(settingsForm, async (values) => {
    for (const [key, value] of Object.entries(values)) {
      if (byKey[key] && byKey[key].value !== value) {
        await run(db.from('settings').update({ value, updated_by: me.user_id }).eq('key', key));
        byKey[key].value = value;
      }
    }
    return 'Settings saved. The website shows them straight away.';
  });

  render(
    pageHead('Settings', 'Values used across the website.'),
    h('div', { class: 'card' }, h('h2', {}, 'Membership dues'), h('p', { class: 'lede' }, 'Leave the amount empty until the trustees agree it. Card payment is only offered for types with an amount.'), plansForm),
    h('div', { style: 'margin-top:1.25rem' }, settingsForm));
}

// --- Staff ------------------------------------------------------------------
async function renderStaff() {
  const rows = await run(db.from('staff').select('*').order('created_at'));
  const invite = h('form', { class: 'form-grid', novalidate: true },
    field('Email', input('email', '', { type: 'email', required: true })),
    field('Name', input('full_name', '', { maxlength: 120 })),
    field('Role', select('role', 'editor', { editor: 'Editor: news and events', welfare: 'Welfare team: welfare enquiries', admin: 'Admin: everything' }), { wide: true }),
    h('div', { class: 'form-actions wide' }, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Give access'), statusBox()));
  onSubmit(invite, async (values) => {
    const { data, error } = await db.functions.invoke('admin-staff', { body: { action: 'invite', ...values } });
    if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
    setTimeout(reload, 1200);
    return data.invited ? `Invitation sent to ${values.email}. They sign in with a code sent to their email and set up two-step sign-in the first time.` : `${values.email} already had an account and now has ${values.role} access.`;
  });

  render(
    pageHead('Staff', 'Everyone who can use this admin area. All staff must use two-step sign-in.'),
    dataTable(['Name', 'Email', 'Role', ''], rows, (row) => h('tr', {},
      h('td', { class: 'row-title' }, row.full_name || '–'),
      h('td', {}, row.email),
      h('td', {}, ROLE_LABELS[row.role]),
      h('td', { class: 'actions' }, row.user_id !== me.user_id && h('button', { class: 'btn btn--small btn--danger', type: 'button', 'data-remove': row.user_id }, 'Remove access')))),
    h('div', { class: 'card', style: 'margin-top:1.25rem' }, h('h2', {}, 'Give someone access'), invite));
  $$('[data-remove]').forEach((button) => button.addEventListener('click', async () => {
    if (!confirm('Remove this person’s access to the admin area?')) return;
    const { error } = await db.functions.invoke('admin-staff', { body: { action: 'remove', user_id: button.dataset.remove } });
    if (error) return alert('Could not remove access.');
    reload();
  }));
}

gate();
