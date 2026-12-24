// NCL website editor: staff edit the real page, like Wix or Squarespace.
// Opened with ?edit on any page by a signed-in editor or admin (with two-step sign-in).
//
//   Click text to type.               Click a button or link to change its words and where it goes.
//   Click a photo to replace it.      Hover a section or a repeated item (a trustee, a menu link,
//   a card) for move, copy and delete. "Add section" offers every kind of section on the site.
//
// Changes save as a draft by themselves; Publish makes them live. Every publish is kept, so
// History can put an earlier version back. The editor's own controls live in a shadow root so
// the site's styles never touch them, and nothing of the editor is saved into the page.
import { authClient } from './ncl-auth.js';
import { applyPageDetails, cleanHtml, customHref, customPath, LAYOUT_REGIONS, markCurrentLinks, pagePath, regionElements, tidyMenus } from './ncl-cms-core.js?v=7';
import { addMenuLink, menuPlaces, removeMenuLinks } from './ncl-menu.js';
import { uploadPhoto as uploadSitePhoto } from './ncl-upload.js';

const db = authClient('ncl-staff');

const BUILT_PAGES = [
  ['index', 'Home'], ['about', 'About us'], ['programmes', 'Programmes'], ['nigeria-house', 'Nigeria House'],
  ['events', 'Events'], ['news', 'News'], ['welfare', 'Welfare and support'], ['membership', 'Membership'],
  ['contact', 'Contact'], ['privacy', 'Privacy policy'], ['gallery', 'Gallery'], ['join', 'Membership registration'],
  ['account', 'My membership'],
];
const RESERVED = new Set([...BUILT_PAGES.map(([p]) => p), 'page', '404', 'admin', 'assets', 'src', 'supabase', 'scripts', 'node_modules', '_layout', 'sitemap', 'robots', 'llms', 'shots', 'form']);
// Links to pages: built pages (about.html), pages added here (new-to-leeds), web, email, phone, same page.
const LINK_OK = /^(https?:\/\/|mailto:|tel:|#|[a-z0-9-]+\.html([?#].*)?$|[a-z0-9]+(-[a-z0-9]+)*(#.*)?$|page\.html\?p=)/i;
const when = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const SECTION_NAMES = {
  banner: 'Page banner', intro: 'Text with photo and quote', features: 'Aims with icons', facts: 'Figures',
  team: 'People', cta: 'Call to action', mission: 'Text with photo slideshow', working: 'How we work',
  causes: 'Programme cards', voice: 'Quote with portrait', press: 'Press band', services: 'Services',
  gallery: 'Photo gallery', events: 'Upcoming events (fills in automatically)', latest: 'Latest news (fills in automatically)',
  listings: 'Event listings', campaign: 'Fundraising campaign', contact: 'Contact details', legal: 'Plain text',
  newsroom: 'News list (fills in automatically)', past: 'Past events (fills in automatically)',
};
const LIVE_SELECTOR = '[data-events-feed], [data-news-feed], [data-news-listing], [data-news-article], [data-dues], [data-social], [data-social-wrap], [data-announcement]';
const LIVE_HELP = [
  ['[data-events-feed]', 'This list fills in from Events in the admin area.', '#events'],
  ['[data-news-feed], [data-news-listing], [data-news-article]', 'This list fills in from News in the admin area.', '#news'],
  ['[data-dues]', 'Dues and bank details come from Settings in the admin area.', '#settings'],
  ['[data-social], [data-social-wrap]', 'Social media links come from Settings in the admin area.', '#settings'],
  ['[data-announcement]', 'The notice bar comes from Settings in the admin area.', '#settings'],
];
const TEXT_SELECTOR = 'h1, h2, h3, h4, h5, h6, p, li, dt, dd, figcaption, blockquote, address, td, th, label, legend, summary, small, strong, em, span, button[type="submit"]';

let regions = {};
let pageMeta = { title: '', description: '', is_custom: Boolean(customPath) };
const dirty = new Set();
const drafts = new Set();
let saveTimer = null;
let saving = Promise.resolve();
let editingEl = null;
let hoverEl = null;
let ui = null;
const undoStack = [];
const redoStack = [];

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

export async function start() {
  document.documentElement.classList.add('ed-on');
  injectPageStyles();
  ui = buildUi();

  const { data } = await db.auth.getSession();
  const session = data.session;
  const role = session ? (await db.from('staff').select('role').eq('user_id', session.user.id).maybeSingle()).data?.role : null;
  const level = session ? (await db.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel : null;
  if (!session || !['admin', 'editor'].includes(role) || level !== 'aal2') {
    showBlocker(session && role && !['admin', 'editor'].includes(role)
      ? 'Your staff account cannot edit the website. Ask an admin to give you the editor role.'
      : 'Sign in to the admin area first, then come back to this page.');
    return;
  }

  regions = regionElements();
  await loadContent();
  markCurrentLinks();
  wirePage();
  pushUndo();
  if (new URLSearchParams(location.search).has('new')) openNewPage();
  else if (new URLSearchParams(location.search).has('copy')) openNewPage({ copy: true });
  // Count unpublished changes on every page, so the status never says all is published when it is not.
  await refreshStatus();
}

async function loadContent() {
  const keys = ['_layout', pagePath];
  const [draftRows, pageRows] = await Promise.all([
    db.from('site_drafts').select('*').in('path', keys),
    db.from('site_pages').select('*').in('path', keys),
  ]);
  for (const key of keys) {
    const row = draftRows.data?.find((r) => r.path === key) ?? pageRows.data?.find((r) => r.path === key);
    if (draftRows.data?.some((r) => r.path === key)) drafts.add(key);
    if (!row) continue;
    const names = key === '_layout' ? LAYOUT_REGIONS : ['main'];
    for (const name of names) {
      if (regions[name] && typeof row.regions?.[name] === 'string') regions[name].innerHTML = await cleanHtml(row.regions[name]);
    }
    if (key === pagePath) pageMeta = { title: row.title || '', description: row.description || '', is_custom: row.is_custom || Boolean(customPath) };
  }
  if (customPath && !draftRows.data?.some((r) => r.path === customPath) && !pageRows.data?.some((r) => r.path === customPath)) {
    toast('This page does not exist yet. Use New page to add it.', 'error');
  }
  applyPageDetails(pageMeta);
  ui.pageName.textContent = pageLabel();
}

const pageLabel = () => BUILT_PAGES.find(([p]) => p === pagePath)?.[1] ?? (pageMeta.title || customPath).replace(/ \| Nigerian Community Leeds$/, '');

// ---------------------------------------------------------------------------
// Page interaction
// ---------------------------------------------------------------------------

const regionOf = (el) => Object.entries(regions).find(([, root]) => root.contains(el))?.[0];
const keyOf = (regionName) => (LAYOUT_REGIONS.includes(regionName) ? '_layout' : pagePath);
const inUi = (event) => event.composedPath().includes(ui.host);

function wirePage() {
  // Nothing on the page navigates or submits while editing.
  document.addEventListener('click', onClick, true);
  document.addEventListener('submit', (e) => e.preventDefault(), true);
  document.addEventListener('mouseover', onHover, true);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('input', (e) => { if (editingEl && editingEl.contains(e.target)) markDirty(regionOf(editingEl)); }, true);
  document.addEventListener('paste', onPaste, true);
  window.addEventListener('scroll', positionBars, { passive: true });
  window.addEventListener('resize', positionBars);
  window.addEventListener('beforeunload', (e) => { if (dirty.size) { saveNow(); e.preventDefault(); } });
}

function onPaste(event) {
  if (!editingEl || !editingEl.contains(event.target)) return;
  event.preventDefault();
  const text = event.clipboardData.getData('text/plain');
  document.execCommand('insertText', false, text);
}

function onKey(event) {
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.key.toLowerCase() === 'z' && !event.shiftKey && !editingEl) { event.preventDefault(); undo(); }
  else if (mod && (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey)) && !editingEl) { event.preventDefault(); redo(); }
  else if (event.key === 'Escape') { stopEditing(); closePopover(); }
  else if (event.key === 'Enter' && editingEl && /^H[1-6]$|^LI$|^DT$|^DD$|^LABEL$|^SMALL$|^STRONG$|^SPAN$|^BUTTON$/.test(editingEl.tagName)) {
    event.preventDefault();
    stopEditing();
  }
}

function onHover(event) {
  if (inUi(event) || document.documentElement.classList.contains('ed-preview')) return;
  const region = regionOf(event.target);
  if (!region) return;
  hoverEl = event.target;
  positionBars();
}

function onClick(event) {
  if (inUi(event)) return;
  const target = event.target;
  const region = regionOf(target);
  if (target.closest('a, button, input, select, textarea, label, summary') || region) event.preventDefault();
  if (document.documentElement.classList.contains('ed-preview') || !region) return;
  event.stopPropagation();
  closePopover();

  const live = target.closest(LIVE_SELECTOR);
  if (live) { stopEditing(); return showLiveHelp(live); }

  const slider = target.closest('[data-slider]');
  if (slider && target.closest('[data-headline], .hero__footer, .hero__media, .hero__arrow, .hero__dots')) { stopEditing(); return openSlideshow(slider, 'hero'); }
  const fader = target.closest('[data-fader]');
  if (fader) { stopEditing(); return openSlideshow(fader, 'fader'); }

  const img = target.closest('img');
  if (img) { stopEditing(); return openImage(img); }

  const field = target.closest('input, select, textarea');
  if (field) { stopEditing(); return openField(field); }

  const link = target.closest('a');
  if (link) { stopEditing(); return openLink(link); }

  const text = textBlockFor(target);
  if (text) return startEditing(text);
  stopEditing();
}

// The smallest element around the click that holds text.
function textBlockFor(target) {
  let el = target.nodeType === 1 ? target : target.parentElement;
  el = el.closest(TEXT_SELECTOR);
  if (!el || !regionOf(el) || el.closest('[data-region]') === el) return null;
  if (el.matches('strong, em, span') && el.parentElement?.closest('h1, h2, h3, h4, h5, h6, p, li, dd, dt, figcaption, blockquote')) {
    el = el.parentElement.closest('h1, h2, h3, h4, h5, h6, p, li, dd, dt, figcaption, blockquote');
  }
  if (el.matches('button') && el.type !== 'submit') return null;
  return el;
}

function startEditing(el) {
  if (editingEl === el) return;
  stopEditing();
  pushUndo();
  editingEl = el;
  el.setAttribute('contenteditable', 'true');
  el.setAttribute('spellcheck', 'true');
  el.classList.add('ed-editing');
  el.focus();
  showFormatBar(el);
}

function stopEditing() {
  if (!editingEl) return;
  const el = editingEl;
  editingEl = null;
  el.removeAttribute('contenteditable');
  el.removeAttribute('spellcheck');
  el.classList.remove('ed-editing');
  if (!el.getAttribute('class')) el.removeAttribute('class');
  ui.format.hidden = true;
  markDirty(regionOf(el));
}

// ---------------------------------------------------------------------------
// Section and item bars
// ---------------------------------------------------------------------------

function sectionOf(el) {
  const main = regions.main;
  if (!main || !main.contains(el) || el === main) return null;
  let node = el;
  while (node.parentElement && node.parentElement !== main) node = node.parentElement;
  return node.parentElement === main ? node : null;
}

// A repeated thing: a list item, or one of several siblings that look the same.
const firstClass = (el) => (el.getAttribute('class') || '').trim().split(/\s+/)[0];
function itemOf(el) {
  let node = el.nodeType === 1 ? el : el.parentElement;
  if (node?.closest('svg')) node = node.closest('svg').parentElement;
  while (node && regionOf(node) && !node.matches('[data-region], main#main')) {
    const parent = node.parentElement;
    if (!parent || parent.matches('main#main')) return null;
    if (node.closest(LIVE_SELECTOR)) return null;
    const similar = [...parent.children].filter((c) => c.tagName === node.tagName && firstClass(c) === firstClass(node));
    if ((node.tagName === 'LI' || similar.length > 1) && !node.matches('section, [data-slide-text], [data-slide], [data-fader-item]')) return node;
    node = parent;
  }
  return null;
}

let barSection = null;
let barItem = null;
function positionBars() {
  if (!ui) return;
  const preview = document.documentElement.classList.contains('ed-preview');
  barSection = hoverEl && !preview ? sectionOf(hoverEl) : null;
  barItem = hoverEl && !preview ? itemOf(hoverEl) : null;
  place(ui.sectionBar, barSection, 'top-left');
  place(ui.addBar, barSection, 'bottom');
  place(ui.itemBar, barItem, 'top-right');
  document.querySelectorAll('.ed-outline').forEach((n) => n.classList.remove('ed-outline'));
  barSection?.classList.add('ed-outline');
  if (editingEl) showFormatBar(editingEl);
}

function place(bar, el, where) {
  if (!el || !document.contains(el)) { bar.hidden = true; return; }
  const r = el.getBoundingClientRect();
  if (r.bottom < 60 || r.top > innerHeight) { bar.hidden = true; return; }
  bar.hidden = false;
  // The item bar sits just outside the item (above it, or below when there is no room), so it never covers what it belongs to.
  const top = where === 'bottom' ? Math.min(r.bottom - 18, innerHeight - 40)
    : where === 'top-right' ? (r.top - 44 >= 62 ? r.top - 44 : r.bottom + 6)
    : Math.max(r.top + 6, 62);
  bar.style.top = `${top}px`;
  if (where === 'top-left') bar.style.left = `${Math.max(r.left + 6, 6)}px`;
  else if (where === 'top-right') bar.style.left = `${Math.max(6, Math.min(r.right - bar.offsetWidth, innerWidth - bar.offsetWidth - 6))}px`;
  else bar.style.left = `${r.left + r.width / 2 - bar.offsetWidth / 2}px`;
  if (bar === ui.sectionBar) ui.sectionName.textContent = sectionLabel(el);
}

const sectionLabel = (el) => SECTION_NAMES[firstClass(el)] ?? 'Section';

function moveEl(el, dir) {
  if (!el) return;
  pushUndo();
  const sibling = dir < 0 ? el.previousElementSibling : el.nextElementSibling;
  if (!sibling) return toast(dir < 0 ? 'This is already first.' : 'This is already last.');
  if (dir < 0) sibling.before(el); else sibling.after(el);
  markDirty(regionOf(el));
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  setTimeout(positionBars, 300);
}

function copyEl(el) {
  if (!el) return;
  pushUndo();
  const copy = el.cloneNode(true);
  freshIds(copy);
  el.after(copy);
  markDirty(regionOf(el));
  positionBars();
  toast('Copied. Click the copy to change it.');
}

function deleteEl(el, what) {
  if (!el) return;
  if (!confirm(`Delete this ${what}? You can undo with the Undo button.`)) return;
  pushUndo();
  const region = regionOf(el);
  el.remove();
  hoverEl = null;
  markDirty(region);
  positionBars();
}

// Copied or added sections get new ids so links, labels and headings still pair up.
function freshIds(root) {
  const suffix = Math.random().toString(36).slice(2, 6);
  const map = {};
  root.querySelectorAll('[id]').forEach((el) => { map[el.id] = `${el.id}-${suffix}`; el.id = map[el.id]; });
  if (root.id) { map[root.id] = `${root.id}-${suffix}`; root.id = map[root.id]; }
  const all = [root, ...root.querySelectorAll('*')];
  for (const el of all) {
    for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for']) {
      if (el.hasAttribute(attr)) el.setAttribute(attr, el.getAttribute(attr).split(' ').map((id) => map[id] ?? id).join(' '));
    }
    const href = el.getAttribute('href');
    if (href?.startsWith('#') && map[href.slice(1)]) el.setAttribute('href', `#${map[href.slice(1)]}`);
  }
}

// ---------------------------------------------------------------------------
// Add a section: every kind of section used on the site
// ---------------------------------------------------------------------------

let library = null;
async function loadLibrary() {
  if (library) return library;
  const found = new Map();
  const parser = new DOMParser();
  await Promise.all(BUILT_PAGES.filter(([p]) => p !== 'account').map(async ([p, name]) => {
    const html = await fetch(`${p}.html`).then((r) => (r.ok ? r.text() : '')).catch(() => '');
    const doc = parser.parseFromString(html, 'text/html');
    doc.querySelectorAll('main#main > section').forEach((section) => {
      const kind = section.className.trim();
      if (!kind || /\b(hero|account)\b/.test(kind) || found.has(kind)) return;
      const heading = section.querySelector('h1, h2, h3')?.textContent.trim() ?? '';
      found.set(kind, { kind, label: SECTION_NAMES[kind.split(' ')[0]] ?? 'Section', from: name, heading, image: section.querySelector('img')?.getAttribute('src') ?? '', html: section.outerHTML });
    });
  }));
  library = [...found.values()].sort((a, b) => a.label.localeCompare(b.label));
  return library;
}

async function openAddSection(after) {
  const list = h('div', { class: 'lib' }, h('p', { class: 'muted' }, 'Loading sections…'));
  openModal('Add a section', 'Pick a section. It is added with sample words and photos from the page it comes from: click them to change them.', list);
  const items = await loadLibrary();
  const formCard = h('button', { class: 'lib__card', type: 'button' },
    h('span', { class: 'lib__noimg' }, 'Form'),
    h('strong', {}, 'A form'),
    h('span', {}, 'One of the forms made in Admin > Forms'),
    h('small', {}, 'People fill it in on this page'));
  formCard.addEventListener('click', () => openFormPicker(after));
  list.replaceChildren(formCard, ...items.map((item) => {
    const card = h('button', { class: 'lib__card', type: 'button' },
      item.image ? h('img', { src: item.image, alt: '', loading: 'lazy' }) : h('span', { class: 'lib__noimg' }, 'Aa'),
      h('strong', {}, item.label),
      h('span', {}, item.heading ? `“${item.heading.slice(0, 60)}”` : ''),
      h('small', {}, `As on the ${item.from} page`));
    card.addEventListener('click', async () => {
      pushUndo();
      const holder = document.createElement('div');
      holder.innerHTML = await cleanHtml(item.html);
      const section = holder.firstElementChild;
      freshIds(section);
      if (after) after.after(section); else regions.main.append(section);
      markDirty('main');
      closeModal();
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast('Section added. Click its words and photos to change them.');
    });
    return card;
  }));
}

// Places a form from Admin > Forms on the page. The page stores only which form it is; the live page draws it.
async function openFormPicker(after) {
  const list = h('div', { class: 'lib' }, h('p', { class: 'muted' }, 'Loading forms…'));
  openModal('Add a form', 'Pick a form. It shows on this page, and its answers arrive in Admin > Forms. To change its questions, edit the form there.', list);
  const forms = await loadForms();
  if (!forms.length) {
    list.replaceChildren(h('p', { class: 'muted' }, 'There are no forms yet. Make one in Admin > Forms, then come back.'));
    return;
  }
  list.replaceChildren(...forms.map((form) => {
    const ready = form.status !== 'draft';
    const card = h('button', { class: 'lib__card', type: 'button', disabled: !ready },
      h('strong', {}, form.title),
      h('span', {}, form.kind === 'membership' ? 'Shows a button to the registration steps' : ready ? (form.status === 'closed' ? 'Closed: shows that it is not taking answers' : 'Open') : 'Draft: publish it in Admin > Forms first'));
    card.addEventListener('click', () => {
      pushUndo();
      const section = document.createElement('section');
      section.className = 'form-embed';
      section.dataset.formEmbed = form.slug;
      section.innerHTML = '<div class="container"><div class="form-embed__slot" data-form-slot><div class="form-embed__placeholder"><strong></strong><span>The form shows here on the live page. To change its questions, edit it in Admin &gt; Forms.</span></div></div></div>';
      section.querySelector('strong').textContent = `Form: ${form.title}`;
      if (after) after.after(section); else regions.main.append(section);
      markDirty('main');
      closeModal();
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast('Form added. It shows on the page once you publish.');
    });
    return card;
  }));
}

// ---------------------------------------------------------------------------
// Text formatting bar
// ---------------------------------------------------------------------------

function showFormatBar(el) {
  const r = el.getBoundingClientRect();
  ui.format.hidden = false;
  ui.format.style.top = `${Math.max(r.top - 46, 62)}px`;
  ui.format.style.left = `${Math.max(Math.min(r.left, innerWidth - ui.format.offsetWidth - 8), 8)}px`;
}

function formatCommand(command) {
  if (!editingEl) return;
  editingEl.focus();
  if (command === 'link') {
    const address = prompt('Link to (a page such as about.html, or a full web address):', 'https://');
    if (address && LINK_OK.test(address.trim())) document.execCommand('createLink', false, address.trim());
  } else if (command === 'unlink') {
    document.execCommand('unlink');
  } else {
    document.execCommand(command);
  }
  markDirty(regionOf(editingEl));
}

// ---------------------------------------------------------------------------
// Pop-overs: links, photos, form fields, automatic lists
// ---------------------------------------------------------------------------

function pageOptions() {
  return [...BUILT_PAGES.map(([p, name]) => [`${p}.html`, name]), ...customPages.map((c) => [customHref(c.path), (c.title || c.path).replace(/ \| Nigerian Community Leeds$/, '')]),
    ...siteForms.filter((f) => f.status !== 'draft' && f.kind !== 'membership').map((f) => [`form.html?f=${f.slug}`, `Form: ${f.title}`])];
}
// Forms made in Admin > Forms, for links and form sections.
let siteForms = [];
async function loadForms() {
  const { data } = await db.from('forms').select('slug, title, status, kind').order('title');
  siteForms = data ?? [];
  return siteForms;
}
let customPages = [];
async function loadCustomPages() {
  const [a, b] = await Promise.all([db.from('site_pages').select('path, title').eq('is_custom', true), db.from('site_drafts').select('path, title').eq('is_custom', true)]);
  const map = new Map();
  [...(a.data ?? []), ...(b.data ?? [])].forEach((row) => map.set(row.path, row));
  customPages = [...map.values()];
}

function textNodesOf(el) {
  return [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
}

async function openLink(link) {
  await Promise.all([loadCustomPages(), loadForms()]);
  const textNodes = textNodesOf(link);
  const hasOnlyText = !link.querySelector('img');
  const textInput = h('input', { type: 'text', value: link.textContent.trim().replace(/\s+/g, ' ') });
  const hrefInput = h('input', { type: 'text', value: link.getAttribute('href') || '', list: 'ed-pages' });
  const datalist = h('datalist', { id: 'ed-pages' }, pageOptions().map(([value, label]) => h('option', { value }, label)));
  const pagePick = h('select', {}, h('option', { value: '' }, 'Choose a page…'), pageOptions().map(([value, label]) => h('option', { value }, label)));
  if (pageOptions().some(([value]) => value === link.getAttribute('href'))) pagePick.value = link.getAttribute('href');
  pagePick.addEventListener('change', () => { if (pagePick.value) hrefInput.value = pagePick.value; });
  const newTab = h('input', { type: 'checkbox' });
  newTab.checked = link.getAttribute('target') === '_blank';
  const apply = h('button', { class: 'btn btn--primary', type: 'button' }, 'Done');
  const remove = h('button', { class: 'btn btn--danger', type: 'button' }, link.closest('p, li, dd') && link.parentElement.childNodes.length > 1 ? 'Remove link' : 'Delete button');

  apply.addEventListener('click', () => {
    const href = hrefInput.value.trim();
    if (href && !LINK_OK.test(href)) return toast('Use a page from the list, or an address starting with https://, mailto: or tel:', 'error');
    pushUndo();
    if (hasOnlyText && textInput.value.trim()) {
      if (textNodes.length) {
        textNodes[0].textContent = ` ${textInput.value.trim()} `.replace(/^ /, link.firstChild === textNodes[0] ? '' : ' ');
        textNodes.slice(1).forEach((n) => n.remove());
      } else {
        link.prepend(textInput.value.trim());
      }
    }
    if (href) link.setAttribute('href', href);
    if (newTab.checked) { link.setAttribute('target', '_blank'); link.setAttribute('rel', 'noopener'); } else { link.removeAttribute('target'); link.removeAttribute('rel'); }
    markDirty(regionOf(link));
    closePopover();
  });
  remove.addEventListener('click', () => {
    pushUndo();
    const region = regionOf(link);
    if (remove.textContent === 'Remove link') link.replaceWith(...link.childNodes);
    else (itemOf(link) && itemOf(link).querySelectorAll('a').length === 1 ? itemOf(link) : link).remove();
    markDirty(region);
    closePopover();
  });

  openPopover(link, 'Button or link',
    hasOnlyText && labelled('Words shown', textInput),
    labelled('Goes to', h('div', { class: 'stack' }, pagePick, hrefInput, datalist), 'Pick a page, or type a web address, email (mailto:) or phone number (tel:).'),
    h('label', { class: 'check' }, newTab, 'Open in a new tab'),
    h('div', { class: 'row' }, apply, remove));
  textInput.focus();
}

async function openImage(img, onChange) {
  const preview = h('img', { class: 'pop__thumb', src: img.currentSrc || img.src, alt: '' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const pick = h('button', { class: 'btn btn--primary', type: 'button' }, 'Upload a new photo');
  const alt = h('input', { type: 'text', value: img.getAttribute('alt') || '' });
  const url = h('input', { type: 'url', placeholder: 'https://', value: '' });
  const apply = h('button', { class: 'btn', type: 'button' }, 'Done');
  pick.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    pick.disabled = true;
    pick.textContent = 'Uploading…';
    try {
      const src = await uploadPhoto(file.files[0]);
      pushUndo();
      setImage(img, src);
      preview.src = src;
      markDirty(regionOf(img));
      onChange?.();
      toast('Photo changed.');
    } catch (error) {
      toast(`Upload failed: ${error.message}`, 'error');
    } finally {
      pick.disabled = false;
      pick.textContent = 'Upload a new photo';
    }
  });
  apply.addEventListener('click', () => {
    pushUndo();
    if (url.value.trim()) {
      if (!/^https:\/\//.test(url.value.trim())) return toast('Web addresses for photos must start with https://', 'error');
      setImage(img, url.value.trim());
    }
    if (img.getAttribute('aria-hidden') !== 'true' && !img.closest('[aria-hidden="true"]')) img.setAttribute('alt', alt.value.trim());
    markDirty(regionOf(img));
    onChange?.();
    closePopover();
  });
  const decorative = img.closest('[aria-hidden="true"]') || img.getAttribute('alt') === '' && img.closest('.banner, .hero');
  openPopover(img, 'Photo', preview, pick, file,
    !decorative && labelled('Description', alt, 'Say what the photo shows, for people who cannot see it.'),
    labelled('Or use a photo from the web', url),
    h('div', { class: 'row' }, apply));
}

function setImage(img, src) {
  img.setAttribute('src', src);
  img.removeAttribute('srcset');
  img.removeAttribute('sizes');
}

const uploadPhoto = (fileObj) => uploadSitePhoto(db, fileObj);

function openField(field) {
  if (field.tagName === 'SELECT') {
    return openPopover(field, 'Choice list', h('p', { class: 'muted' }, 'The choices in this list are linked to the membership and enquiry records, so they can only be changed by a developer. Click the label above it to change its wording.'));
  }
  const placeholder = h('input', { type: 'text', value: field.getAttribute('placeholder') || '' });
  const apply = h('button', { class: 'btn btn--primary', type: 'button' }, 'Done');
  apply.addEventListener('click', () => {
    pushUndo();
    if (placeholder.value.trim()) field.setAttribute('placeholder', placeholder.value.trim()); else field.removeAttribute('placeholder');
    markDirty(regionOf(field));
    closePopover();
  });
  openPopover(field, 'Form box', labelled('Hint shown inside the box', placeholder, 'Click the label above the box to change its wording.'), h('div', { class: 'row' }, apply));
}

function showLiveHelp(live) {
  const [, text, hash] = LIVE_HELP.find(([selector]) => live.matches(selector) || live.closest(selector)) ?? [null, 'This part fills in automatically.', '#dashboard'];
  openPopover(live, 'Fills in automatically', h('p', {}, text), h('a', { class: 'btn btn--primary', href: `admin/${hash}`, target: '_blank', rel: 'noopener' }, 'Open the admin area'));
}

// ---------------------------------------------------------------------------
// Slideshows: the homepage photos and captions, and photo faders
// ---------------------------------------------------------------------------

function openSlideshow(root, kind) {
  const body = h('div', { class: 'slides' });
  const draw = () => {
    const images = [...root.querySelectorAll(kind === 'hero' ? '[data-slide]' : '[data-fader-item]')];
    const texts = kind === 'hero' ? [...root.querySelectorAll('[data-slide-text]')] : [];
    body.replaceChildren(...images.map((img, i) => {
      const parts = texts[i] ? ['line1', 'line2', 'title', 'meta', 'text'].map((name) => {
        const el = texts[i].querySelector(`[data-part="${name}"]`);
        const label = { line1: 'Big heading, first line', line2: 'Big heading, second line', title: 'Caption title', meta: 'Caption detail', text: 'Caption text' }[name];
        const input = name === 'text' ? h('textarea', { rows: 3 }) : h('input', { type: 'text' });
        input.value = el?.textContent.trim() ?? '';
        input.addEventListener('focus', () => pushUndo(), { once: true });
        input.addEventListener('input', () => { if (el) el.textContent = input.value; syncHero(root); markDirty(regionOf(root)); });
        return labelled(label, input);
      }) : [];
      const thumb = h('button', { class: 'slide__thumb', type: 'button', title: 'Change photo' }, h('img', { src: img.currentSrc || img.src, alt: '' }), h('span', {}, 'Change photo'));
      thumb.addEventListener('click', () => openImage(img, draw));
      const up = smallBtn('Move earlier', '↑', () => { swapSlides(images, texts, i, i - 1); draw(); });
      const down = smallBtn('Move later', '↓', () => { swapSlides(images, texts, i, i + 1); draw(); });
      const del = smallBtn('Remove', '✕', () => {
        if (images.length < 2) return toast('Keep at least one photo.', 'error');
        if (!confirm('Remove this slide?')) return;
        pushUndo(); img.remove(); texts[i]?.remove(); resetActive(root, kind); syncHero(root); markDirty(regionOf(root)); draw();
      });
      return h('div', { class: 'slide' }, h('div', { class: 'slide__head' }, h('strong', {}, `${kind === 'hero' ? 'Slide' : 'Photo'} ${i + 1}`), h('span', { class: 'row' }, up, down, del)), thumb, ...parts);
    }), h('button', { class: 'btn btn--primary', type: 'button', onclick: '' }, kind === 'hero' ? 'Add a slide' : 'Add a photo'));
    body.lastElementChild.addEventListener('click', () => {
      pushUndo();
      const lastImg = images[images.length - 1];
      const copy = lastImg.cloneNode(true);
      copy.classList.remove('is-active');
      copy.removeAttribute('fetchpriority');
      copy.setAttribute('loading', 'lazy');
      lastImg.after(copy);
      if (kind === 'hero') { const t = texts[texts.length - 1].cloneNode(true); texts[texts.length - 1].after(t); }
      markDirty(regionOf(root));
      draw();
      toast('Slide added as a copy of the last one. Change its photo and words.');
    });
  };
  draw();
  openPanel(kind === 'hero' ? 'Homepage slideshow' : 'Photo slideshow', kind === 'hero'
    ? 'The photos change every few seconds, each with its own heading and caption.'
    : 'The photos fade from one to the next.', body);
}

function swapSlides(images, texts, a, b) {
  if (b < 0 || b >= images.length) return;
  pushUndo();
  const [first, second] = a < b ? [a, b] : [b, a];
  images[second].after(images[first]);
  images[first].before(images[second]);
  if (texts[first] && texts[second]) { texts[second].after(texts[first]); texts[first].before(texts[second]); }
  const root = images[a].closest('[data-slider], [data-fader]');
  resetActive(root, root.matches('[data-slider]') ? 'hero' : 'fader');
  syncHero(root);
  markDirty(regionOf(images[a]));
}

function resetActive(root, kind) {
  const images = [...root.querySelectorAll(kind === 'hero' ? '[data-slide]' : '[data-fader-item]')];
  images.forEach((img, i) => {
    img.classList.toggle('is-active', i === 0);
    if (i === 0) { img.removeAttribute('loading'); } else { img.setAttribute('loading', 'lazy'); img.removeAttribute('fetchpriority'); }
  });
}

// The heading and caption on show are the first slide's.
function syncHero(root) {
  if (!root.matches('[data-slider]')) return;
  const first = root.querySelector('[data-slide-text]');
  if (!first) return;
  const part = (n) => first.querySelector(`[data-part="${n}"]`)?.textContent.trim() ?? '';
  const headline = root.querySelector('[data-headline]');
  if (headline) headline.replaceChildren(part('line1'), ...(part('line2') ? [document.createElement('br'), part('line2')] : []));
  const set = (sel, text) => { const el = root.querySelector(sel); if (el) el.textContent = text; };
  set('[data-caption-title]', part('title'));
  set('[data-caption-meta]', part('meta'));
  set('[data-caption-text]', part('text'));
}

// ---------------------------------------------------------------------------
// Saving, publishing, undo
// ---------------------------------------------------------------------------

function serialize(name) {
  const clone = regions[name].cloneNode(true);
  clone.querySelectorAll('[contenteditable]').forEach((el) => { el.removeAttribute('contenteditable'); el.removeAttribute('spellcheck'); });
  clone.querySelectorAll('[class*="ed-"]').forEach((el) => {
    [...el.classList].filter((c) => c.startsWith('ed-')).forEach((c) => el.classList.remove(c));
    if (!el.getAttribute('class')) el.removeAttribute('class');
  });
  if (LAYOUT_REGIONS.includes(name)) {
    clone.querySelectorAll('a[aria-current]').forEach((a) => a.removeAttribute('aria-current'));
    tidyMenus(clone);
  }
  return clone.innerHTML;
}

function markDirty(regionName) {
  if (!regionName) return;
  dirty.add(keyOf(regionName));
  ui.undo.disabled = false;
  setStatus('Saving…', 'busy');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 1200);
}

function saveNow() {
  clearTimeout(saveTimer);
  const keys = [...dirty];
  dirty.clear();
  if (!keys.length) return saving;
  saving = saving.then(async () => {
    try {
      for (const key of keys) {
        const names = key === '_layout' ? LAYOUT_REGIONS.filter((n) => regions[n]) : ['main'];
        const out = {};
        for (const name of names) out[name] = await cleanHtml(serialize(name));
        const row = key === '_layout'
          ? { path: '_layout', is_custom: false, title: '', description: '', regions: out, updated_at: new Date().toISOString() }
          : { path: key, is_custom: pageMeta.is_custom, title: pageMeta.title, description: pageMeta.description, regions: out, updated_at: new Date().toISOString() };
        const { error } = await db.from('site_drafts').upsert(row);
        if (error) throw error;
        drafts.add(key);
      }
      setStatus('Draft saved: not published yet', 'draft');
    } catch (error) {
      keys.forEach((k) => dirty.add(k));
      setStatus('Not saved. Check your connection.', 'error');
      toast(`Could not save: ${error.message}`, 'error');
    }
  });
  return saving;
}

function snapshot() {
  return Object.fromEntries(Object.keys(regions).map((name) => [name, serialize(name)]));
}
function pushUndo() {
  const snap = snapshot();
  const last = undoStack[undoStack.length - 1];
  if (last && JSON.stringify(last) === JSON.stringify(snap)) return;
  undoStack.push(snap);
  if (undoStack.length > 60) undoStack.shift();
  redoStack.length = 0;
  ui.undo.disabled = undoStack.length < 2;
}
function restore(snap) {
  stopEditing();
  closePopover();
  for (const [name, html] of Object.entries(snap)) {
    if (regions[name] && regions[name].innerHTML !== html) { regions[name].innerHTML = html; markDirty(name); }
  }
  hoverEl = null;
  positionBars();
}
function undo() {
  stopEditing();
  const current = snapshot();
  let target = undoStack.pop();
  if (target && JSON.stringify(target) === JSON.stringify(current)) target = undoStack.pop();
  if (!target) { ui.undo.disabled = true; return toast('Nothing to undo.'); }
  redoStack.push(current);
  restore(target);
  undoStack.push(target);
  ui.undo.disabled = undoStack.length < 2;
  ui.redo.disabled = false;
}
function redo() {
  const target = redoStack.pop();
  if (!target) return;
  undoStack.push(snapshot());
  restore(target);
  ui.redo.disabled = !redoStack.length;
}

async function refreshStatus() {
  const { data: waiting } = await db.from('site_drafts').select('path, publish_at');
  drafts.clear();
  (waiting ?? []).forEach((row) => drafts.add(row.path));
  const now = (waiting ?? []).filter((r) => !r.publish_at).length;
  const later = (waiting ?? []).filter((r) => r.publish_at).sort((a, b) => a.publish_at.localeCompare(b.publish_at));
  if (!drafts.size) return setStatus('Everything is published', 'ok');
  const parts = [];
  if (now) parts.push(`${now === 1 ? '1 page has' : `${now} pages have`} changes not published yet`);
  if (later.length) parts.push(`${later.length} scheduled, next ${when.format(new Date(later[0].publish_at))}`);
  setStatus(`Draft: ${parts.join('; ')}`, 'draft');
}

// Publish lists every unpublished change on the site, not only this page's, so nothing is left behind
// as a draft after moving between pages. Each can go live now or at a chosen time.
async function publish() {
  stopEditing();
  await saveNow();
  if (dirty.size) {
    setStatus('Not published: your latest change is not saved', 'error');
    return toast('Your latest change could not be saved, so nothing was published. Check your internet connection and try again.', 'error');
  }
  const { data: waiting, error: listError } = await db.from('site_drafts').select('path, title, is_custom, publish_at, updated_at').order('updated_at', { ascending: false });
  if (listError) { setStatus('Not published', 'error'); return toast(`Could not publish: ${listError.message}`, 'error'); }
  if (!waiting.length) { await refreshStatus(); return toast('Everything is already published.'); }

  const rows = waiting.map((row) => {
    const box = h('input', { type: 'checkbox' });
    box.checked = !row.publish_at;
    const cancel = row.publish_at && h('button', { class: 'btn btn--small', type: 'button' }, 'Cancel schedule');
    cancel?.addEventListener('click', async () => {
      const { error } = await db.from('site_drafts').update({ publish_at: null }).eq('path', row.path);
      if (error) return toast(error.message, 'error');
      row.publish_at = null;
      cancel.replaceWith(h('small', { class: 'muted' }, 'Schedule cancelled'));
      refreshStatus();
    });
    return { row, box, el: h('div', { class: 'pub__row' },
      h('label', { class: 'check' }, box, h('span', {}, h('strong', {}, draftName(row)),
        h('small', { class: 'muted' }, row.publish_at ? `Scheduled for ${when.format(new Date(row.publish_at))}` : 'Not published yet'))),
      cancel) };
  });

  const nowRadio = h('input', { type: 'radio', name: 'ed-when', value: 'now' });
  const laterRadio = h('input', { type: 'radio', name: 'ed-when', value: 'later' });
  nowRadio.checked = true;
  const at = h('input', { type: 'datetime-local', step: 300 });
  const soon = new Date(Date.now() + 60 * 60 * 1000);
  soon.setMinutes(0, 0, 0);
  at.value = new Date(soon.getTime() - soon.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  at.addEventListener('focus', () => { laterRadio.checked = true; go.textContent = 'Schedule'; });
  const go = h('button', { class: 'btn btn--primary', type: 'button' }, 'Publish now');
  nowRadio.addEventListener('change', () => { go.textContent = 'Publish now'; });
  laterRadio.addEventListener('change', () => { go.textContent = 'Schedule'; });

  go.addEventListener('click', async () => {
    const chosen = rows.filter((r) => r.box.checked).map((r) => r.row);
    if (!chosen.length) return toast('Tick at least one page.', 'error');
    go.disabled = true;
    if (laterRadio.checked) {
      const time = new Date(at.value);
      if (Number.isNaN(time.getTime()) || time.getTime() < Date.now() + 60000) { go.disabled = false; return toast('Choose a time in the future.', 'error'); }
      const { error } = await db.from('site_drafts').update({ publish_at: time.toISOString() }).in('path', chosen.map((r) => r.path));
      go.disabled = false;
      if (error) return toast(`Could not schedule: ${error.message}`, 'error');
      closeModal();
      await refreshStatus();
      return toast(`Scheduled for ${when.format(time)}. It goes live within a minute of that time.`);
    }
    closeModal();
    setStatus('Publishing…', 'busy');
    const failed = [];
    for (const row of chosen) {
      const { error } = await db.rpc('publish_site_page', { p_path: row.path });
      if (error && error.code !== 'P0002') { failed.push(`${draftName(row)} (${error.message})`); continue; }
      try { localStorage.removeItem(`ncl-cms:${row.path}`); } catch { /* storage blocked */ }
    }
    await refreshStatus();
    if (failed.length) {
      setStatus('Some changes were not published', 'error');
      return toast(`Could not publish: ${failed.join('; ')}`, 'error');
    }
    toast(chosen.length === 1 ? `Published ${draftName(chosen[0])}.` : `Published ${chosen.length} pages.`);
  });

  openModal('Publish', 'Everyone visiting the website will see these changes. A scheduled page also takes any changes you make before its time.',
    h('div', { class: 'pub' }, rows.map((r) => r.el)),
    h('div', { class: 'pub__when' },
      h('label', { class: 'check' }, nowRadio, 'Now'),
      h('label', { class: 'check' }, laterRadio, 'Later, at', at)),
    h('div', { class: 'row' }, go));
}

function draftName(row) {
  if (row.path === '_layout') return 'Header, menu and footer';
  const built = BUILT_PAGES.find(([p]) => p === row.path);
  if (built) return built[1];
  return (row.title || row.path).replace(/ \| Nigerian Community Leeds$/, '');
}

async function discard() {
  stopEditing();
  if (!drafts.size && !dirty.size) return toast('There are no unpublished changes.');
  if (!confirm('Throw away all changes that are not published yet, on this page and in the header, menu and footer?')) return;
  dirty.clear();
  clearTimeout(saveTimer);
  await saving;
  await db.from('site_drafts').delete().in('path', ['_layout', pagePath]);
  if (pageMeta.is_custom && !(await db.from('site_pages').select('path').eq('path', pagePath).maybeSingle()).data) {
    location.href = '/admin/#website';
    return;
  }
  location.reload();
}

// ---------------------------------------------------------------------------
// Page settings, history, new page
// ---------------------------------------------------------------------------

function openPageSettings() {
  const title = h('input', { type: 'text', value: pageMeta.title || document.title, maxlength: 120 });
  const description = h('textarea', { rows: 3, maxlength: 320 });
  description.value = pageMeta.description || document.querySelector('meta[name="description"]')?.content || '';
  const save = h('button', { class: 'btn btn--primary', type: 'button' }, 'Save');
  save.addEventListener('click', () => {
    pageMeta.title = title.value.trim();
    pageMeta.description = description.value.trim();
    applyPageDetails(pageMeta);
    ui.pageName.textContent = pageLabel();
    dirty.add(pagePath);
    saveNow();
    closeModal();
    toast('Saved as a draft. Publish to make it live.');
  });
  const parts = [
    labelled('Page title', title, 'Shown in the browser tab and in Google results. Aim for 50 to 60 characters.'),
    labelled('Description', description, 'Shown under the title in Google results. Aim for 150 to 160 characters.'),
    h('div', { class: 'row' }, save),
  ];
  if (pageMeta.is_custom) {
    const del = h('button', { class: 'btn btn--danger', type: 'button' }, 'Delete this page');
    del.addEventListener('click', async () => {
      if (!confirm('Delete this page from the website? It is taken out of the menu too. Links to it on other pages will stop working.')) return;
      if (removeMenuLinks({ header: regions.header, menu: regions.menu, footer: regions.footer }, pagePath)) {
        markDirty('header');
        await saveNow();
      }
      const { error } = await db.rpc('delete_site_page', { p_path: pagePath });
      if (error) return toast(error.message, 'error');
      sessionStorage.setItem('ncl-admin-note', 'Page deleted. Publish the header, menu and footer to take it out of the menu.');
      location.href = '/admin/#website';
    });
    parts.push(h('hr'), del);
  }
  openModal('Page settings', `For “${pageLabel()}”.`, ...parts);
}

async function openHistory() {
  const list = h('div', { class: 'history' }, h('p', { class: 'muted' }, 'Loading…'));
  openModal('History', 'Every time changes were published. Restoring puts that version back as a draft, so you can check it before publishing.', list);
  const { data, error } = await db.from('site_versions').select('id, path, published_at').in('path', [pagePath, '_layout']).order('published_at', { ascending: false }).limit(40);
  if (error) return list.replaceChildren(h('p', {}, error.message));
  if (!data.length) return list.replaceChildren(h('p', { class: 'muted' }, 'Nothing has been published from the editor yet.'));
  const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  list.replaceChildren(...data.map((v) => {
    const btn = h('button', { class: 'btn', type: 'button' }, 'Restore');
    btn.addEventListener('click', async () => {
      if (!confirm('Put this version back as a draft? Your unpublished changes to the same part will be replaced.')) return;
      await saveNow();
      const { error: e } = await db.rpc('restore_site_version', { p_id: v.id });
      if (e) return toast(e.message, 'error');
      location.reload();
    });
    return h('div', { class: 'history__row' }, h('span', {}, h('strong', {}, v.path === '_layout' ? 'Header, menu and footer' : pageLabel()), h('small', {}, when.format(new Date(v.published_at)))), btn);
  }));
}

// ---------------------------------------------------------------------------
// Starting layouts for a new page: a banner plus sections taken from the site's own pages, with
// placeholder words (so nothing out of date goes live by mistake) and the site's photos as stand-ins.
// ---------------------------------------------------------------------------

const TEMPLATES = [
  { id: 'plain', name: 'Plain text', text: 'A heading and paragraphs, like the privacy page.', parts: [] },
  { id: 'story', name: 'Story with photo', text: 'Text beside a photo, your aims with icons, then a call to action.', parts: [['about', 'intro'], ['about', 'features'], ['about', 'cta']] },
  { id: 'programme', name: 'Programme or project', text: 'Photo and description cards with key facts, a photo gallery and a call to action.', parts: [['programmes', 'listings', 2], ['index', 'gallery'], ['about', 'cta']] },
  { id: 'event', name: 'Event', text: 'One featured event with its details and a button, then a call to action.', parts: [['events', 'listings listings--featured'], ['events', 'cta']] },
  { id: 'support', name: 'Support or service', text: 'An introduction, the areas of support with icons, and how to book.', parts: [['welfare', 'intro'], ['welfare', 'services services--page'], ['events', 'cta']] },
  { id: 'appeal', name: 'Appeal or campaign', text: 'A campaign with photo and figures, then a call to action.', parts: [['welfare', 'campaign'], ['about', 'cta']] },
  { id: 'people', name: 'People', text: 'Photos and names of people, then a call to action.', parts: [['about', 'team', 5], ['about', 'cta']], portraits: true },
  { id: 'gallery', name: 'Photo gallery', text: 'A grid of photos, then a call to action.', parts: [['index', 'gallery'], ['about', 'cta']] },
];

const sourcePages = new Map();
async function sourceSection(page, className) {
  if (!sourcePages.has(page)) {
    sourcePages.set(page, fetch(`/${page}.html`).then((r) => r.text()).then((html) => new DOMParser().parseFromString(html, 'text/html')));
  }
  const doc = await sourcePages.get(page);
  return [...doc.querySelectorAll('main#main > section')].find((s) => s.getAttribute('class') === className) ?? null;
}

function setOwnText(el, text) {
  [...el.childNodes].filter((n) => n.nodeType === 3).forEach((n) => n.remove());
  el.prepend(text);
}

// Placeholder words in place of the original page's, and fewer repeats.
function blankOut(section, keep = 4) {
  section.querySelectorAll('details, [data-reveal]').forEach((el) => (el.matches('details') ? el.remove() : el.removeAttribute('data-reveal')));
  // Repeated items (cards, people, list points): keep a few.
  // Photo grids are left whole, since their layout expects every tile.
  if (!section.matches('.gallery')) {
    section.querySelectorAll('*').forEach((parent) => {
      const groups = new Map();
      for (const child of parent.children) {
        const key = `${child.tagName}.${(child.getAttribute('class') || '').split(' ')[0]}`;
        groups.set(key, [...(groups.get(key) ?? []), child]);
      }
      for (const same of groups.values()) {
        const limit = same[0].matches('li') && !same[0].children.length ? 3 : keep;
        if (same.length > limit) same.slice(limit).forEach((c) => c.remove());
      }
    });
  }
  section.querySelectorAll('p + p + p').forEach((el) => el.remove());
  section.querySelectorAll('.eyebrow').forEach((el) => { el.textContent = 'Short label'; });
  section.querySelectorAll('h1, h2').forEach((el) => { el.textContent = 'Your heading'; });
  section.querySelectorAll('h3, h4, h5, h6').forEach((el) => { el.textContent = 'Title'; });
  section.querySelectorAll('p:not(.eyebrow)').forEach((el) => { el.textContent = el.textContent.trim().length < 40 ? 'Short detail' : 'Write a sentence or two here. Click to change it.'; });
  section.querySelectorAll('li').forEach((el) => { if (!el.querySelector('img, a, h3, h4, p')) el.textContent = 'A point to make'; });
  section.querySelectorAll('dt').forEach((el) => { el.textContent = 'Label:'; });
  section.querySelectorAll('dd').forEach((el) => { el.textContent = 'Detail'; });
  section.querySelectorAll('.pill').forEach((el) => { el.textContent = 'Category'; });
  section.querySelectorAll('blockquote').forEach((el) => { el.textContent = 'A short quote.'; });
  section.querySelectorAll('figcaption').forEach((el) => { el.textContent = 'Caption'; });
  section.querySelectorAll('a').forEach((a) => {
    const buttons = [...(a.parentElement?.children ?? [])].filter((c) => c.matches('a.button'));
    const label = a.matches('.arrow-link') ? 'Read more ' : buttons.indexOf(a) > 0 ? 'Find out more' : 'Get in touch';
    if (!a.closest('li') || a.matches('.button, .arrow-link')) setOwnText(a, label);
    a.setAttribute('href', 'contact.html');
    a.removeAttribute('target');
  });
  // Figures such as "60+" or "£500".
  section.querySelectorAll('span, strong, b, em, small, div').forEach((el) => {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (own && /^[£$]?[\d.,]+[k+%]*$/i.test(own)) setOwnText(el, '100');
  });
  section.querySelectorAll('img').forEach((img) => img.setAttribute('alt', ''));
  section.querySelectorAll('[aria-current]').forEach((el) => el.removeAttribute('aria-current'));
  freshIds(section);
  return section;
}

// A plain grey stand-in for a person's photo, so real people never appear under placeholder names.
const PORTRAIT = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="#e6e9e5"/><circle cx="200" cy="190" r="78" fill="#c3cbc4"/><path d="M60 470c12-96 70-150 140-150s128 54 140 150z" fill="#c3cbc4"/><text x="200" y="458" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#5f6b64">Click to add a photo</text></svg>')}`;

async function templateHtml(templateId, name, parent) {
  const template = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
  if (!template.parts.length) return newPageHtml(name, parent);
  const sections = [];
  for (const [page, className, keep] of template.parts) {
    const section = await sourceSection(page, className);
    if (!section) continue;
    const blank = blankOut(section.cloneNode(true), keep);
    if (template.portraits) {
      blank.querySelectorAll('img').forEach((img) => { img.setAttribute('src', PORTRAIT); img.removeAttribute('srcset'); });
      // Initials tiles (people without a photo) become stand-in photos too.
      blank.querySelectorAll('.member__blank').forEach((tile) => { const img = document.createElement('img'); img.setAttribute('src', PORTRAIT); img.setAttribute('alt', ''); tile.replaceWith(img); });
    }
    sections.push(blank.outerHTML);
  }
  return bannerHtml(name, parent) + sections.join('\n') ;
}

function bannerHtml(title, parent) {
  return newPageHtml(title, parent).split('<section class="legal">')[0];
}

function newPageHtml(title, parent) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const middle = parent ? `<li><a href="${esc(parent.href)}">${esc(parent.label)}</a></li>` : '';
  return `
    <section class="banner" aria-labelledby="banner-title">
      <img class="banner__image" src="https://nigerialeeds.org.uk/wp-content/uploads/2020/03/img_0906-1024x683.jpg" alt="" fetchpriority="high">
      <div class="container">
        <h1 class="banner__title" id="banner-title">${esc(title)}</h1>
        <nav aria-label="Breadcrumb"><ol class="crumbs"><li><a href="index.html">Home</a></li>${middle}<li aria-current="page">${esc(title)}</li></ol></nav>
      </div>
    </section>
    <section class="legal">
      <div class="container legal__body">
        <h2>Heading</h2>
        <p>Click here and type the words for this page.</p>
      </div>
    </section>`;
}

// A copy of this page's sections, with the banner heading and breadcrumb set to the new page.
async function copiedHtml(name, parent) {
  const doc = document.implementation.createHTMLDocument('');
  const box = doc.createElement('div');
  box.innerHTML = await cleanHtml(serialize('main'));
  const heading = box.querySelector('.banner__title');
  if (heading) heading.textContent = name;
  const crumbs = box.querySelector('.crumbs');
  if (crumbs) {
    const item = (text, href) => { const li = doc.createElement('li'); if (href) { const a = doc.createElement('a'); a.href = href; a.textContent = text; li.append(a); } else { li.setAttribute('aria-current', 'page'); li.textContent = text; } return li; };
    crumbs.replaceChildren(item('Home', 'index.html'), ...(parent ? [item(parent.label, parent.href)] : []), item(name));
  }
  return box.innerHTML;
}

async function openNewPage({ copy = false } = {}) {
  if (copy && !regions.main) return toast('This page cannot be copied: its main part is the members\' account area.', 'error');
  const title = h('input', { type: 'text', maxlength: 80, placeholder: 'For example: New to Leeds' });
  if (copy) title.value = `${pageLabel()} (copy)`;
  const slug = h('input', { type: 'text', maxlength: 60 });
  let slugTouched = false;
  title.addEventListener('input', () => { if (!slugTouched) slug.value = slugify(title.value); });
  slug.addEventListener('input', () => { slugTouched = true; });
  const places = menuPlaces(regions.header);
  const place = h('select', {},
    h('option', { value: 'none' }, 'Not in the menu'),
    h('option', { value: '' }, 'In the main menu, at the end'),
    places.map((item) => h('option', { value: item.href }, `Under ${item.label}`)));
  let templateId = 'plain';
  const picker = copy ? null : h('div', { class: 'tpl', role: 'radiogroup', 'aria-label': 'Start from' }, TEMPLATES.map((t) => {
    const card = h('button', { class: 'tpl__card', type: 'button', role: 'radio', 'aria-checked': String(t.id === templateId) },
      h('span', { class: 'tpl__art', 'aria-hidden': 'true' }, h('i', { class: 'tpl__banner' }), ...(t.parts.length ? t.parts : [['', 'legal']]).map(([, kind]) => h('i', { class: `tpl__block tpl__block--${kind.split(' ')[0]}` }))),
      h('strong', {}, t.name), h('small', {}, t.text));
    card.addEventListener('click', () => {
      templateId = t.id;
      picker.querySelectorAll('.tpl__card').forEach((c) => c.setAttribute('aria-checked', String(c === card)));
    });
    return card;
  }));
  const create = h('button', { class: 'btn btn--primary', type: 'button' }, copy ? 'Create the copy' : 'Create page');
  create.addEventListener('click', async () => {
    const name = title.value.trim();
    const path = slugify(slug.value || name);
    if (!name || !path) return toast('Give the page a name.', 'error');
    if (RESERVED.has(path)) return toast('That web address is already used by a page on the site. Choose another.', 'error');
    const [a, b] = await Promise.all([db.from('site_pages').select('path').eq('path', path).maybeSingle(), db.from('site_drafts').select('path').eq('path', path).maybeSingle()]);
    if (a.data || b.data) return toast('A page with that web address already exists.', 'error');
    create.disabled = true;
    const parent = places.find((item) => item.href === place.value);
    stopEditing();
    const main = copy ? await copiedHtml(name, parent) : await templateHtml(templateId, name, parent);
    const { error } = await db.from('site_drafts').insert({ path, is_custom: true, title: `${name} | Nigerian Community Leeds`.slice(0, 120), description: '', regions: { main } });
    if (error) { create.disabled = false; return toast(error.message, 'error'); }
    if (place.value !== 'none') {
      addMenuLink({ header: regions.header, menu: regions.menu }, { href: customHref(path), label: name, parentHref: place.value });
      markDirty('header');
    }
    await saveNow();
    location.href = `/${customHref(path)}?edit`;
  });
  const address = h('small', { class: 'muted' });
  const showAddress = () => { address.textContent = `Web address: ${location.host}/${slugify(slug.value || title.value) || '…'}`; };
  title.addEventListener('input', showAddress);
  slug.addEventListener('input', showAddress);
  slug.value = slugify(title.value);
  showAddress();
  openModal(copy ? 'Copy this page' : 'New page', copy
    ? `The new page starts with every section of “${pageLabel()}”, including changes not published yet. Change what you need once it opens. It stays private until you publish it.`
    : 'Choose how the page starts. Every part can be changed, moved or deleted once it opens, and more sections added. It stays private until you publish it.',
    labelled('Page name', title),
    labelled('Short web address', slug, 'Lower-case words joined by hyphens.'), address,
    labelled('Where in the menu', place, places.length ? 'Choosing "Under …" also shows that page in the breadcrumb above the title. You can move the link later.' : ''),
    picker && h('div', { class: 'field' }, h('span', {}, 'Start from'), picker),
    h('div', { class: 'row' }, create));
  title.focus();
}

const slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

// ---------------------------------------------------------------------------
// Editor interface (shadow DOM)
// ---------------------------------------------------------------------------

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') el.className = v; else if (k === 'onclick') continue; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false || child === '') continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}
const labelled = (label, control, hint) => h('label', { class: 'field' }, h('span', {}, label), control, hint && h('small', {}, hint));
function smallBtn(label, symbol, handler) {
  const b = h('button', { class: 'mini', type: 'button', title: label, 'aria-label': label }, symbol);
  b.addEventListener('click', (e) => { e.stopPropagation(); handler(); });
  return b;
}

function setStatus(text, kind) {
  if (!ui) return;
  ui.status.textContent = text;
  ui.status.dataset.kind = kind;
}

function toast(text, kind = 'ok') {
  const t = h('div', { class: `toast toast--${kind}`, role: 'status' }, text);
  ui.toasts.append(t);
  setTimeout(() => t.remove(), 4200);
}

let popAnchor = null;
function openPopover(anchor, title, ...content) {
  popAnchor = anchor;
  anchor.classList.add('ed-selected');
  ui.pop.replaceChildren(h('div', { class: 'pop__head' }, h('strong', {}, title), smallBtn('Close', '✕', closePopover)), ...content.filter(Boolean));
  ui.pop.hidden = false;
  const r = anchor.getBoundingClientRect();
  const w = Math.min(340, innerWidth - 16);
  ui.pop.style.width = `${w}px`;
  ui.pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
  const below = r.bottom + 8;
  ui.pop.style.top = `${Math.max(64, below + ui.pop.offsetHeight > innerHeight ? Math.max(64, r.top - ui.pop.offsetHeight - 8) : below)}px`;
}
function closePopover() {
  if (!ui) return;
  ui.pop.hidden = true;
  popAnchor?.classList.remove('ed-selected');
  if (popAnchor && !popAnchor.getAttribute('class')) popAnchor.removeAttribute('class');
  popAnchor = null;
}

function openModal(title, lede, ...content) {
  ui.modalBody.replaceChildren(h('h2', {}, title), lede && h('p', { class: 'muted' }, lede), ...content);
  ui.modal.showModal();
}
const closeModal = () => ui.modal.close();

function openPanel(title, lede, content) {
  ui.panelBody.replaceChildren(h('h2', {}, title), h('p', { class: 'muted' }, lede), content);
  ui.panel.hidden = false;
}

function showBlocker(message) {
  const link = h('a', { class: 'btn btn--primary', href: `/admin/?next=${encodeURIComponent(location.pathname.split('/').pop() + location.search)}` }, 'Go to the admin sign-in');
  const view = h('a', { class: 'btn', href: location.pathname.split('/').pop() + location.search.replace(/[?&]edit(=[^&]*)?/, '').replace(/^&/, '?') || 'index.html' }, 'View the page instead');
  ui.root.querySelector('.bar__right').hidden = true;
  ui.status.textContent = '';
  ui.modalBody.replaceChildren(h('h2', {}, 'Website editor'), h('p', {}, message), h('div', { class: 'row' }, link, view));
  ui.modal.showModal();
  ui.modal.addEventListener('cancel', (e) => e.preventDefault());
}

function buildUi() {
  const host = document.createElement('div');
  host.id = 'ncl-editor';
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.append(h('style', {}, UI_CSS));

  const pageName = h('strong', { class: 'bar__page' }, '');
  const status = h('span', { class: 'bar__status', role: 'status' }, 'Loading…');
  const button = (label, cls, handler, title) => { const b = h('button', { class: `btn ${cls}`, type: 'button', title: title || label }, label); b.addEventListener('click', handler); return b; };

  const pages = h('select', { class: 'bar__pages', 'aria-label': 'Go to page' }, h('option', { value: '' }, 'Pages…'));
  const fillPages = async () => {
    await loadCustomPages();
    pages.replaceChildren(h('option', { value: '' }, 'Go to page…'), ...pageOptions().filter(([v]) => v !== 'account.html').map(([value, label]) => h('option', { value }, label)));
  };
  pages.addEventListener('focus', fillPages, { once: true });
  pages.addEventListener('change', async () => {
    if (!pages.value) return;
    await saveNow();
    location.href = `/${pages.value}${pages.value.includes('?') ? '&' : '?'}edit`;
  });

  const undoBtn = button('Undo', 'btn--ghost', undo, 'Undo (Ctrl+Z)');
  const redoBtn = button('Redo', 'btn--ghost', redo, 'Redo (Ctrl+Y)');
  undoBtn.disabled = true;
  redoBtn.disabled = true;
  const previewBtn = button('Preview', 'btn--ghost', () => {
    stopEditing(); closePopover();
    const on = document.documentElement.classList.toggle('ed-preview');
    previewBtn.textContent = on ? 'Back to editing' : 'Preview';
    positionBars();
  });
  const menuBtn = button('Phone menu', 'btn--ghost', () => {
    const menu = regions.menu;
    if (!menu) return;
    if (menu.open) { menu.close(); menuBtn.textContent = 'Phone menu'; } else { menu.show(); menuBtn.textContent = 'Close phone menu'; }
  }, 'Show the menu people see on phones, to edit it');

  const bar = h('div', { class: 'bar' },
    h('div', { class: 'bar__left' }, h('span', { class: 'bar__brand' }, 'Editing'), pageName, pages, status),
    h('div', { class: 'bar__right' },
      undoBtn, redoBtn, menuBtn,
      button('Page settings', 'btn--ghost', openPageSettings),
      button('History', 'btn--ghost', openHistory),
      button('New page', 'btn--ghost', () => openNewPage()),
      button('Copy page', 'btn--ghost', () => openNewPage({ copy: true }), 'Make a new page that starts as a copy of this one'),
      previewBtn,
      button('Discard', 'btn--ghost', discard, 'Throw away unpublished changes'),
      button('Publish', 'btn--primary', publish),
      button('Exit', 'btn--ghost', async () => { await saveNow(); location.href = '/admin/#website'; })));

  const sectionName = h('span', { class: 'tag' }, 'Section');
  const sectionBar = h('div', { class: 'float', hidden: true }, sectionName,
    smallBtn('Move section up', '↑', () => moveEl(barSection, -1)),
    smallBtn('Move section down', '↓', () => moveEl(barSection, 1)),
    smallBtn('Copy section', '⧉', () => copyEl(barSection)),
    smallBtn('Delete section', '🗑', () => deleteEl(barSection, 'section')));
  const addBar = h('div', { class: 'float float--add', hidden: true });
  const addBtn = h('button', { class: 'add', type: 'button' }, '+ Add section');
  addBtn.addEventListener('click', () => openAddSection(barSection));
  addBar.append(addBtn);
  const itemBar = h('div', { class: 'float float--item', hidden: true }, h('span', { class: 'tag tag--soft' }, 'Item'),
    smallBtn('Move earlier', '←', () => moveEl(barItem, -1)),
    smallBtn('Move later', '→', () => moveEl(barItem, 1)),
    smallBtn('Copy', '⧉', () => copyEl(barItem)),
    smallBtn('Delete', '🗑', () => deleteEl(barItem, 'item')));

  const fmt = (label, symbol, command) => { const b = h('button', { class: 'mini', type: 'button', title: label, 'aria-label': label }, symbol); b.addEventListener('mousedown', (e) => { e.preventDefault(); formatCommand(command); }); return b; };
  const format = h('div', { class: 'float float--format', hidden: true },
    fmt('Bold', 'B', 'bold'), fmt('Italic', 'I', 'italic'), fmt('Add link', '🔗', 'link'), fmt('Remove link', '⛓', 'unlink'));
  const done = h('button', { class: 'mini mini--done', type: 'button' }, 'Done');
  done.addEventListener('mousedown', (e) => { e.preventDefault(); stopEditing(); });
  format.append(done);

  const pop = h('div', { class: 'pop', hidden: true });
  const modalBody = h('div', { class: 'modal__body' });
  const modal = h('dialog', { class: 'modal' }, h('form', { method: 'dialog', class: 'modal__close' }, h('button', { class: 'mini', 'aria-label': 'Close' }, '✕')), modalBody);
  const panelBody = h('div', { class: 'panel__body' });
  const panelClose = smallBtn('Close', '✕', () => { panel.hidden = true; });
  const panel = h('aside', { class: 'panel', hidden: true }, h('div', { class: 'panel__top' }, panelClose), panelBody);
  const toasts = h('div', { class: 'toasts' });

  root.append(bar, sectionBar, addBar, itemBar, format, pop, panel, modal, toasts);
  return { host, root, pageName, status, undo: undoBtn, redo: redoBtn, sectionBar, sectionName, addBar, itemBar, format, pop, modal, modalBody, panel, panelBody, toasts };
}

function injectPageStyles() {
  const style = document.createElement('style');
  style.id = 'ncl-editor-page';
  style.textContent = `
    html.ed-on { scroll-padding-top: 160px; }
    html.ed-on body { padding-top: 56px; }
    html.ed-on .site-header { top: 56px; }
    html.ed-on.ed-preview body { padding-top: 0; }
    html.ed-on.ed-preview .site-header { top: 0; }
    html.ed-on:not(.ed-preview) main#main *, html.ed-on:not(.ed-preview) [data-region] * { cursor: text; }
    html.ed-on:not(.ed-preview) main#main img, html.ed-on:not(.ed-preview) [data-region] img,
    html.ed-on:not(.ed-preview) main#main a, html.ed-on:not(.ed-preview) [data-region] a { cursor: pointer; }
    html.ed-on:not(.ed-preview) main#main :is(h1,h2,h3,h4,h5,h6,p,li,dt,dd,figcaption,blockquote,img,a,label):hover,
    html.ed-on:not(.ed-preview) [data-region] :is(h1,h2,h3,h4,h5,h6,p,li,dt,dd,a,img,address):hover {
      outline: 2px dashed rgb(0 135 81 / 0.55); outline-offset: 3px;
    }
    html.ed-on .ed-outline { outline: 1px solid rgb(0 135 81 / 0.35) !important; outline-offset: -1px; }
    html.ed-on .ed-editing { outline: 2px solid #008751 !important; outline-offset: 3px; background: rgb(0 135 81 / 0.06); border-radius: 2px; }
    html.ed-on .ed-selected { outline: 3px solid #008751 !important; outline-offset: 3px; }
    html.ed-on [data-reveal] { opacity: 1 !important; transform: none !important; clip-path: none !important; }
    html.ed-on [data-latest][hidden] { display: none; }
  `;
  document.head.append(style);
}

const UI_CSS = `
  :host { all: initial; font: 400 14px/1.5 "Nunito Sans", "Segoe UI", system-ui, sans-serif; color: #17201b; }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .bar { position: fixed; inset: 0 0 auto 0; z-index: 2147483000; display: flex; align-items: center; justify-content: space-between; gap: 12px;
    height: 56px; padding: 0 12px; background: #13251b; color: #fff; box-shadow: 0 2px 12px rgb(0 0 0 / 0.2); overflow-x: auto; }
  .bar__left, .bar__right { display: flex; align-items: center; gap: 8px; white-space: nowrap; flex: none; }
  .bar__brand { padding: 3px 8px; border-radius: 999px; background: #008751; font-size: 12px; font-weight: 700; }
  .bar__page { font-weight: 700; }
  .bar__pages { max-width: 150px; height: 32px; border-radius: 8px; border: 1px solid rgb(255 255 255 / 0.25); background: transparent; color: #fff; font: inherit; }
  .bar__pages option { color: #17201b; }
  .bar__status { font-size: 12px; color: #b8ecd0; }
  .bar__status[data-kind="draft"] { color: #f0c467; }
  .bar__status[data-kind="error"] { color: #ff9c88; }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 34px; padding: 0 12px; border: 1px solid #cfd4ce;
    border-radius: 8px; background: #fff; color: #17201b; font: 700 13px/1 inherit; font-family: inherit; text-decoration: none; cursor: pointer; }
  .btn:disabled { opacity: 0.45; cursor: default; }
  .btn--primary { border-color: #008751; background: #008751; color: #fff; }
  .btn--danger { border-color: #b2442e; background: #fff; color: #9a3a26; }
  .bar .btn--ghost { border-color: rgb(255 255 255 / 0.22); background: transparent; color: #fff; }
  .bar .btn--ghost:hover:not(:disabled) { background: rgb(255 255 255 / 0.1); }
  .float { position: fixed; z-index: 2147482990; display: flex; align-items: center; gap: 4px; padding: 4px; border-radius: 10px; background: #13251b; box-shadow: 0 4px 14px rgb(0 0 0 / 0.25); }
  .float--add { background: transparent; box-shadow: none; padding: 0; }
  .float--item { background: #fff; border: 1px solid #cfd4ce; }
  .tag { padding: 0 8px; color: #fff; font-size: 12px; font-weight: 700; }
  .tag--soft { color: #5f6b64; }
  .mini { display: inline-grid; place-items: center; min-width: 30px; height: 30px; padding: 0 6px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: 700 14px/1 inherit; font-family: inherit; cursor: pointer; }
  .float .mini { color: #fff; }
  .float--item .mini { color: #17201b; }
  .mini:hover { background: rgb(127 127 127 / 0.2); }
  .mini--done { padding: 0 10px; background: #008751; color: #fff !important; }
  .add { padding: 8px 14px; border: 0; border-radius: 999px; background: #008751; color: #fff; font: 700 13px/1 inherit; font-family: inherit; cursor: pointer; box-shadow: 0 4px 14px rgb(0 0 0 / 0.25); }
  .pop { position: fixed; z-index: 2147483001; display: grid; gap: 12px; padding: 14px; border: 1px solid #e3e6e2; border-radius: 14px; background: #fff; box-shadow: 0 12px 40px rgb(0 0 0 / 0.22); max-height: calc(100vh - 80px); overflow: auto; }
  .pop__head { display: flex; align-items: center; justify-content: space-between; }
  .pop__thumb { width: 100%; max-height: 160px; object-fit: cover; border-radius: 10px; background: #f4f5f3; }
  .field { display: grid; gap: 5px; }
  .field > span { font-size: 13px; font-weight: 700; }
  .field small, .muted { color: #5f6b64; font-size: 12px; }
  input[type="text"], input[type="url"], input:not([type]), textarea, select { width: 100%; min-height: 36px; padding: 7px 10px; border: 1px solid #cfd4ce; border-radius: 8px; font: 400 14px/1.4 inherit; font-family: inherit; color: #17201b; background: #fff; }
  input:focus, textarea:focus, select:focus { outline: 2px solid #008751; outline-offset: 0; }
  .stack { display: grid; gap: 6px; }
  .check { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .modal { width: min(760px, calc(100vw - 24px)); max-height: calc(100vh - 48px); overflow: auto; padding: 0; border: 0; border-radius: 16px; box-shadow: 0 20px 60px rgb(0 0 0 / 0.3); }
  .modal::backdrop { background: rgb(0 0 0 / 0.45); }
  .modal__close { position: absolute; top: 10px; right: 10px; }
  .modal__body { display: grid; gap: 14px; padding: 22px; }
  h2 { margin: 0; font-size: 20px; }
  p { margin: 0; }
  hr { width: 100%; border: 0; border-top: 1px solid #e3e6e2; }
  .lib { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
  .lib__card { display: grid; gap: 4px; padding: 8px; border: 1px solid #e3e6e2; border-radius: 12px; background: #fff; text-align: left; font: inherit; cursor: pointer; }
  .lib__card:hover:not(:disabled) { border-color: #008751; box-shadow: 0 0 0 3px rgb(0 135 81 / 0.15); }
  .lib__card:disabled { opacity: 0.55; cursor: default; }
  .lib__card img, .lib__noimg { width: 100%; height: 90px; object-fit: cover; border-radius: 8px; background: #f4f5f3; }
  .lib__noimg { display: grid; place-items: center; color: #5f6b64; font-size: 28px; font-weight: 700; }
  .lib__card span { color: #5f6b64; font-size: 12px; }
  .lib__card small { color: #007346; font-size: 11px; font-weight: 700; }
  .history { display: grid; gap: 6px; }
  .pub { display: grid; gap: 6px; max-height: 40vh; overflow: auto; }
  .tpl { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; }
  .tpl__card { display: grid; gap: 4px; align-content: start; padding: 8px; border: 1px solid #e3e6e2; border-radius: 12px; background: #fff; text-align: left; font: inherit; cursor: pointer; }
  .tpl__card:hover { border-color: #9cc9b2; }
  .tpl__card[aria-checked="true"] { border-color: #008751; box-shadow: 0 0 0 3px rgb(0 135 81 / 0.18); }
  .tpl__card strong { font-size: 13px; }
  .tpl__card small { color: #5f6b64; font-size: 12px; line-height: 1.35; }
  .tpl__art { display: grid; gap: 3px; padding: 6px; margin-bottom: 4px; border-radius: 8px; background: #f4f5f3; }
  .tpl__art i { display: block; height: 10px; border-radius: 3px; background: #d5dbd5; }
  .tpl__art .tpl__banner { height: 18px; background: #2f5e46; }
  .tpl__art .tpl__block--intro, .tpl__art .tpl__block--listings, .tpl__art .tpl__block--campaign { height: 22px; background: linear-gradient(90deg, #b9cfc2 0 45%, #d5dbd5 45%); }
  .tpl__art .tpl__block--gallery, .tpl__art .tpl__block--team { height: 18px; background: repeating-linear-gradient(90deg, #b9cfc2 0 22%, #f4f5f3 22% 26%); }
  .tpl__art .tpl__block--features, .tpl__art .tpl__block--services { height: 16px; background: repeating-linear-gradient(90deg, #d5dbd5 0 30%, #f4f5f3 30% 35%); }
  .tpl__art .tpl__block--cta { height: 12px; background: #008751; }
  .tpl__art .tpl__block--legal { height: 30px; background: repeating-linear-gradient(180deg, #d5dbd5 0 4px, transparent 4px 8px); }
  .pub__row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border: 1px solid #e3e6e2; border-radius: 10px; }
  .pub__row .check span { display: grid; }
  .pub__when { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; }
  .pub__when input[type="datetime-local"] { width: auto; min-height: 34px; padding: 4px 8px; border: 1px solid #cfd4ce; border-radius: 8px; font: inherit; }
  .history__row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border: 1px solid #e3e6e2; border-radius: 10px; }
  .history__row small { display: block; color: #5f6b64; }
  .panel { position: fixed; top: 56px; right: 0; bottom: 0; z-index: 2147482995; width: min(380px, 100vw); overflow: auto; background: #fff; border-left: 1px solid #e3e6e2; box-shadow: -8px 0 30px rgb(0 0 0 / 0.15); }
  .panel__top { position: sticky; top: 0; display: flex; justify-content: flex-end; padding: 8px; background: #fff; }
  .panel__body { display: grid; gap: 12px; padding: 0 16px 24px; }
  .slides { display: grid; gap: 14px; }
  .slide { display: grid; gap: 10px; padding: 12px; border: 1px solid #e3e6e2; border-radius: 12px; }
  .slide__head { display: flex; align-items: center; justify-content: space-between; }
  .slide__thumb { position: relative; padding: 0; border: 0; border-radius: 10px; overflow: hidden; cursor: pointer; }
  .slide__thumb img { display: block; width: 100%; height: 130px; object-fit: cover; }
  .slide__thumb span { position: absolute; inset: auto 8px 8px auto; padding: 4px 8px; border-radius: 999px; background: rgb(0 0 0 / 0.65); color: #fff; font-size: 12px; font-weight: 700; }
  .toasts { position: fixed; left: 50%; bottom: 18px; z-index: 2147483002; display: grid; gap: 8px; translate: -50% 0; }
  .toast { padding: 10px 16px; border-radius: 10px; background: #13251b; color: #fff; font-weight: 600; box-shadow: 0 6px 20px rgb(0 0 0 / 0.25); }
  .toast--error { background: #9a3a26; }
  .bar__right .btn { flex: none; }
  @media (max-width: 700px) {
    .bar { justify-content: flex-start; padding: 0 8px; }
    .bar__brand, .bar__page { display: none; }
    .bar__status { max-width: 96px; white-space: normal; line-height: 1.2; }
    .bar__right .btn--primary { order: -1; }
  }
`;
