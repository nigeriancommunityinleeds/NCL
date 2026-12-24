// Shared helpers for the website editor and the published content (no side effects, so it can be
// imported by both ncl-cms.js and ncl-editor.js).
//
// Every page has editable regions: <main id="main"> (the page's own content) and the shared
// [data-region] parts in the layout (topbar, header, menu, footer), stored under the "_layout" key.
// Pages added by staff live at /<name>. The build writes each one out as <name>.html (body
// data-custom); until it has run, the host's 404.html shows the page from the database instead.
// page.html?p=<name> still works for old links.

const params = new URLSearchParams(location.search);
const cleanSlug = (text) => (text || '').toLowerCase().replace(/\.html$/, '').replace(/[^a-z0-9-]/g, '');
export const builtPage = document.body.dataset.page || 'index';
const pathSlug = () => cleanSlug(decodeURIComponent(location.pathname.replace(/\/+$/, '').split('/').pop()));
export const customPath = document.body.hasAttribute('data-custom') ? builtPage
  : builtPage === 'page' ? cleanSlug(params.get('p'))
  : builtPage === '404' ? pathSlug()
  : '';
export const pagePath = customPath || builtPage;
// The web address of a page added by staff.
export const customHref = (slug) => slug;

export const LAYOUT_REGIONS = ['topbar', 'header', 'menu', 'footer'];

// The editable elements of this page, by region name.
export function regionElements() {
  const found = {};
  const main = document.querySelector('main#main');
  if (main && document.body.dataset.cmsLock !== 'main') found.main = main;
  document.querySelectorAll('[data-region]').forEach((el) => { found[el.dataset.region] = el; });
  return found;
}

// HTML from the editor is cleaned before it is shown: no scripts, event handlers or unsafe links.
// Embedded frames are kept only for maps and videos from known sites.
const FRAME_HOSTS = ['www.google.com', 'maps.google.com', 'www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'];
let purifier;
export async function cleanHtml(html) {
  if (!purifier) {
    const { default: DOMPurify } = await import('https://cdn.jsdelivr.net/npm/dompurify@3.2.4/+esm');
    DOMPurify.addHook('uponSanitizeElement', (node, data) => {
      if (data.tagName !== 'iframe') return;
      let host = '';
      try { host = new URL(node.getAttribute('src') || '', location.href).hostname; } catch { /* invalid address */ }
      if (!FRAME_HOSTS.includes(host)) node.remove();
    });
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'A' && node.getAttribute('target') === '_blank') node.setAttribute('rel', 'noopener');
    });
    purifier = DOMPurify;
  }
  return purifier.sanitize(html, {
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['target', 'fetchpriority', 'loading', 'allow', 'allowfullscreen', 'referrerpolicy', 'srcset', 'sizes'],
    FORBID_TAGS: ['style', 'script', 'base', 'meta', 'link', 'object', 'embed'],
  });
}

// Mark the menu link for the page being shown (the layout is shared, so it cannot be stored).
// A link to another page of the site, without .html: about.html#team becomes /about#team, index.html becomes /.
const PAGE_LINK = /^(?:\.?\/)?([a-z0-9-]+)\.html(?=$|[?#])/i;
export const cleanHref = (href) => (href || '').replace(PAGE_LINK, (_, name) => `/${name.toLowerCase() === 'index' ? '' : name}`);
export function cleanLinks(root = document) {
  root.querySelectorAll?.('a[href]').forEach((link) => {
    const href = link.getAttribute('href');
    const clean = cleanHref(href);
    if (clean !== href) link.setAttribute('href', clean);
  });
}
// Links added later (news, events, menus drawn by scripts) are cleaned as they appear.
export function watchLinks() {
  cleanLinks();
  new MutationObserver((changes) => {
    for (const change of changes) {
      for (const node of change.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches('a[href]')) cleanLinks(node.parentNode || node);
        else cleanLinks(node);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
}

export function markCurrentLinks() {
  const page = (href) => {
    const path = (href || '').split('#')[0].split('?')[0].replace(/^\.?\//, '').replace(/\.html$/, '');
    return path === '' || path === 'index' ? 'index' : path;
  };
  const here = customPath || builtPage;
  document.querySelectorAll('[data-region="header"] a, [data-region="menu"] a').forEach((link) => {
    link.removeAttribute('aria-current');
    const raw = link.getAttribute('href') || '';
    if (!raw || /^[a-z]+:/i.test(raw) || raw.startsWith('#')) return;
    const same = page(raw) === here || (customPath && raw.replace(/^\//, '') === `page.html?p=${customPath}`);
    if (same) link.setAttribute('aria-current', 'page');
  });
}

export function applyRegions(regions, only) {
  const elements = regionElements();
  for (const [name, html] of Object.entries(regions || {})) {
    if (only && !only.includes(name)) continue;
    if (elements[name] && typeof html === 'string') {
      elements[name].innerHTML = html;
      tidyMenus(elements[name]);
    }
  }
}

// A dropdown with no links left becomes a plain menu item again, without its arrow.
export function tidyMenus(root) {
  root.querySelectorAll('ul.submenu').forEach((sub) => {
    if (sub.querySelector('a[href]')) return;
    const li = sub.parentElement;
    sub.remove();
    li?.classList.remove('has-submenu');
    if (li && !li.getAttribute('class')) li.removeAttribute('class');
    li?.querySelector(':scope > a > svg')?.remove();
    const link = li?.querySelector(':scope > a');
    if (link) link.textContent = link.textContent.trim();
  });
}

export function applyPageDetails({ title, description }) {
  if (customPath) {
    const url = `${location.origin}/${customPath}`;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
  }
  if (title) {
    document.title = title;
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
  }
  if (description) {
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);
  }
}


// News stories: only the formatting the story editor offers is kept (headings, bold, italic, lists,
// quotes, links, photos with captions). Older stories are plain text, where blank lines separate paragraphs.
const STORY_TAGS = ['p', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'blockquote', 'a', 'br', 'figure', 'img', 'figcaption', 'cite'];
const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const isPlainStory = (body) => !/<(p|h[23]|ul|ol|blockquote|figure|strong|em|a|br)\b/i.test(body || '');
export function plainToStoryHtml(body) {
  return (body || '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean)
    .map((t) => `<p>${escapeText(t).replace(/\n/g, '<br>')}</p>`).join('');
}
export async function cleanStory(body) {
  await cleanHtml('');
  const html = purifier.sanitize(isPlainStory(body) ? plainToStoryHtml(body) : body, {
    ALLOWED_TAGS: STORY_TAGS,
    ALLOWED_ATTR: ['href', 'src', 'alt', 'target', 'rel', 'loading'],
  });
  const box = document.createElement('template');
  box.innerHTML = html;
  return fixStoryNesting(box.content) ? box.innerHTML : html;
}

// A heading or paragraph must not hold other blocks. Pasting into a heading can make
// <h3><p>…</p></h3>, which the browser cannot turn back into a paragraph. The inner blocks win:
// the wrapper goes and any loose text beside them becomes its own paragraph.
const STORY_BLOCKS = 'p, h2, h3, ul, ol, blockquote, figure';
export function fixStoryNesting(root) {
  let changed = false;
  for (const el of [...root.querySelectorAll('h2, h3, p')]) {
    if (!el.parentNode || !el.querySelector(STORY_BLOCKS)) continue;
    const doc = el.ownerDocument;
    const out = doc.createDocumentFragment();
    let loose = null;
    for (const child of [...el.childNodes]) {
      if (child.nodeType === 1 && child.matches(STORY_BLOCKS)) {
        loose = null;
        out.append(child);
      } else {
        if (!loose && child.nodeType === 3 && !child.textContent.trim()) continue;
        if (!loose) { loose = doc.createElement(el.tagName === 'P' ? 'p' : el.tagName.toLowerCase()); out.append(loose); }
        loose.append(child);
      }
    }
    el.replaceWith(out);
    changed = true;
  }
  return changed;
}
