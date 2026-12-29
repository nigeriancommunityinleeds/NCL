// Applies content published in the website editor, then starts the page scripts.
// Published HTML comes from the site_pages table; the last copy is kept in localStorage so a
// returning visitor sees it at once. Without published content the page keeps its built HTML.
// ?edit opens the website editor instead (staff only; see ncl-editor.js).
import { SUPABASE_KEY, SUPABASE_URL } from './ncl-config.js?v=2';
import { applyPageDetails, applyRegions, cleanHtml, customPath, LAYOUT_REGIONS, markCurrentLinks, pagePath, watchLinks } from './ncl-cms-core.js?v=7';

const editing = new URLSearchParams(location.search).has('edit');
const CACHE_PREFIX = 'ncl-cms:';

const readCache = (key) => {
  try { return JSON.parse(localStorage.getItem(CACHE_PREFIX + key) || 'null'); } catch { return null; }
};
const writeCache = (key, value) => {
  try {
    if (value) localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
    else localStorage.removeItem(CACHE_PREFIX + key);
  } catch { /* storage full or blocked: the page still works */ }
};

async function fetchPublished(paths) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const list = paths.map((p) => `"${p}"`).join(',');
    const response = await fetch(`${SUPABASE_URL}/rest/v1/site_pages?select=path,is_custom,title,description,regions,published_at&path=in.(${list})`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function showMissingPage() {
  const main = document.querySelector('main#main');
  if (!main) return;
  main.innerHTML = '';
  const section = document.createElement('section');
  section.className = 'legal';
  section.innerHTML = '<div class="container legal__body"><h1>Page not found</h1><p>This page may have been moved or removed. <a href="index.html">Go to the homepage</a>.</p></div>';
  main.append(section);
  document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex');
}

function done() {
  document.documentElement.classList.remove('cms-wait');
  if (location.hash) {
    try { document.querySelector(decodeURIComponent(location.hash))?.scrollIntoView(); } catch { /* not an element id */ }
  }
}

// The build writes published content into the page files and notes when each part was published
// (meta ncl-cms-baked), so the page only changes when something newer has been published since.
function bakedStamps() {
  try { return JSON.parse(document.querySelector('meta[name="ncl-cms-baked"]')?.content || '{}'); } catch { return {}; }
}

async function startPublicPage() {
  const keys = ['_layout', pagePath];
  const baked = bakedStamps();
  const shown = { ...baked };

  // 1. A returning visitor gets the last known content straight away, unless the page file is as new.
  const cached = Object.fromEntries(keys.map((k) => [k, readCache(k)]));
  let changed = false;
  for (const key of keys) {
    if (!cached[key] || (baked[key] && cached[key].published_at <= baked[key])) continue;
    applyRegions(cached[key].regions, key === '_layout' ? LAYOUT_REGIONS : ['main']);
    shown[key] = cached[key].published_at;
    changed = true;
  }
  if (customPath && cached[customPath]) applyPageDetails(cached[customPath]);
  if (changed) markCurrentLinks();

  // 2. Check for newer content.
  try {
    const rows = await fetchPublished(keys);
    for (const key of keys) {
      const row = rows.find((r) => r.path === key);
      if (!row) {
        if (cached[key] && shown[key] === cached[key].published_at) {
          writeCache(key, null);
          location.reload();
          return;
        }
        continue;
      }
      if (shown[key] === row.published_at) {
        if (baked[key] === row.published_at) writeCache(key, null); // the page file is up to date
        continue;
      }
      const regions = {};
      for (const [name, html] of Object.entries(row.regions || {})) regions[name] = await cleanHtml(html);
      applyRegions(regions, key === '_layout' ? LAYOUT_REGIONS : ['main']);
      writeCache(key, { regions, title: row.title, description: row.description, published_at: row.published_at });
      shown[key] = row.published_at;
    }
    const pageRow = rows.find((r) => r.path === pagePath);
    if (pageRow && (customPath || pageRow.title)) applyPageDetails(pageRow);
    if (customPath && !pageRow) showMissingPage();
    if (customPath && pageRow) document.querySelector('meta[name="robots"]')?.setAttribute('content', 'index, follow');
    markCurrentLinks();
  } catch {
    // Offline or the database is unavailable: keep what is on the page.
    if (customPath && !cached[customPath] && !baked[customPath]) showMissingPage();
  }
}

async function startPageScripts() {
  done();
  await import('./main.js?v=6');
  await import('./v2.js?v=6');
  await import('./ncl-site.js?v=32');
}

if (editing) {
  document.documentElement.classList.remove('cms-wait');
  import('./ncl-editor.js?v=12').then((editor) => editor.start());
} else {
  startPublicPage().finally(() => { watchLinks(); return startPageScripts(); });
}
