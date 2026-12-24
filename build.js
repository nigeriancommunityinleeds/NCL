// Builds the site: wraps each page in src/pages with src/layout.html, fills in the
// SEO tags, and writes the finished pages plus sitemap.xml and robots.txt next to this script.
// It also folds in what staff have published in the website editor (the Supabase site_pages table):
// edited pages, the shared header, menu and footer, and pages they added, which are written out as
// <name>.html so the host serves them at /<name>. 404.html shows a just-published page until the next build.
// Usage: npm install (once), then node build.js. Set NCL_NO_CMS=1 to build only from src.
const fs = require('fs');
const path = require('path');

// The address the site is published at. Canonical URLs, the sitemap and social tags depend on it.
const SITE_URL = 'https://nigerialeeds.org.uk';
// Google Analytics 4 measurement ID (looks like G-XXXXXXXXXX). Leave empty to ship no tracking.
const GA_MEASUREMENT_ID = '';
const DEFAULT_SHARE_IMAGE = 'https://nigerialeeds.org.uk/wp-content/uploads/2020/03/img_1047-1024x683.jpg';

const root = __dirname;
const pagesDir = path.join(root, 'src', 'pages');
const layout = fs.readFileSync(path.join(root, 'src', 'layout.html'), 'utf8');

// Each page starts with a one-line JSON comment: <!--meta {"title": ..., "description": ..., ...} -->
const META = /^<!--meta\s+(\{.*\})\s*-->\s*/;

const ORGANISATION = {
  '@context': 'https://schema.org',
  '@type': 'NGO',
  name: 'Nigerian Community Leeds',
  alternateName: 'NCL',
  url: `${SITE_URL}/`,
  logo: 'https://nigerialeeds.org.uk/wp-content/uploads/2013/03/logo-e1364282303320.png',
  description:
    'A registered charity supporting people who are Nigerian by birth, ancestry and descent, marriage, naturalisation or adoption in and around Leeds.',
  address: {
    '@type': 'PostalAddress',
    streetAddress: '25 Compton Road',
    addressLocality: 'Leeds',
    addressRegion: 'West Yorkshire',
    postalCode: 'LS9 7BJ',
    addressCountry: 'GB',
  },
  telephone: '+44 7786 967385',
  email: 'admin@nigerialeeds.org.uk',
  identifier: { '@type': 'PropertyValue', name: 'Charity Commission number', value: '1129681' },
};

const escapeAttribute = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
// Pages added in the website editor have clean addresses (/new-to-leeds).
const customFiles = new Set();
// Every page is addressed without .html (/about, not /about.html); the host serves /<name> from <name>.html.
const urlOf = (file) => (file === 'index.html' ? `${SITE_URL}/` : `${SITE_URL}/${file.replace(/\.html$/, '')}`);
// Links between pages lose the .html too: about.html#team becomes /about#team, index.html becomes /.
const cleanLinks = (html) => html.replace(/(\shref=")(?:\.?\/)?([a-z0-9-]+)\.html(?=[?#"])/gi, (_, attr, name) => `${attr}/${name.toLowerCase() === 'index' ? '' : name}`);
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

function structuredData(file, meta) {
  const blocks = [jsonLd(ORGANISATION)];
  if (file !== 'index.html') {
    blocks.push(
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: urlOf('index.html') },
          { '@type': 'ListItem', position: 2, name: meta.name, item: urlOf(file) },
        ],
      }),
    );
  }
  return blocks.join('\n  ');
}

function analytics() {
  if (!GA_MEASUREMENT_ID) return '';
  return `<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', '${GA_MEASUREMENT_ID}');
  </script>`;
}

function checkLengths(file, meta) {
  if (meta.title.length > 60) console.warn(`  ! ${file}: title is ${meta.title.length} characters (aim for 50 to 60)`);
  if (meta.description.length < 120 || meta.description.length > 160) {
    console.warn(`  ! ${file}: description is ${meta.description.length} characters (aim for 150 to 160)`);
  }
}

// ---------------------------------------------------------------------------
// Website editor content
// ---------------------------------------------------------------------------

const LAYOUT_REGIONS = ['topbar', 'header', 'menu', 'footer'];
const RESERVED = new Set(['page', '404', 'admin', 'assets', 'src', 'supabase', 'scripts', 'node_modules', 'index', 'sitemap', 'robots', 'llms', 'shots']);
const MANIFEST = path.join(root, '.cms-pages.json');

// The live Supabase address and public key, as the site itself uses them.
function liveBackend() {
  const config = fs.readFileSync(path.join(root, 'assets', 'js', 'ncl-config.js'), 'utf8');
  const url = config.match(/'(https:\/\/[a-z0-9]+\.supabase\.co)'/)?.[1];
  const keys = config.match(/sb_publishable_[A-Za-z0-9_-]+/g) || [];
  return url && keys.length ? { url, key: keys[keys.length - 1] } : null;
}

async function loadPublished() {
  if (process.env.NCL_NO_CMS) return [];
  // For testing: NCL_CMS_JSON=rows.json uses those rows instead of the live database.
  if (process.env.NCL_CMS_JSON) return JSON.parse(fs.readFileSync(process.env.NCL_CMS_JSON, 'utf8'));
  const backend = liveBackend();
  if (!backend) return [];
  try {
    const response = await fetch(`${backend.url}/rest/v1/site_pages?select=path,is_custom,title,description,regions,published_at`, {
      headers: { apikey: backend.key, Authorization: `Bearer ${backend.key}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.warn(`  ! could not load the website editor content (${error.message}); building from src only`);
    return null;
  }
}

// The same cleaning the site does in the browser (ncl-cms-core.js), so nothing unsafe is written into a page.
function makeCleaner() {
  let JSDOM;
  let createDOMPurify;
  try {
    ({ JSDOM } = require('jsdom'));
    createDOMPurify = require('dompurify');
  } catch {
    return null;
  }
  const FRAME_HOSTS = ['www.google.com', 'maps.google.com', 'www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'];
  const purify = createDOMPurify(new JSDOM('').window);
  purify.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName !== 'iframe') return;
    let host = '';
    try { host = new URL(node.getAttribute('src') || '', SITE_URL).hostname; } catch { /* invalid address */ }
    if (!FRAME_HOSTS.includes(host)) node.remove();
  });
  purify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.getAttribute('target') === '_blank') node.setAttribute('rel', 'noopener');
  });
  return (html) => purify.sanitize(html, {
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['target', 'fetchpriority', 'loading', 'allow', 'allowfullscreen', 'referrerpolicy', 'srcset', 'sizes'],
    FORBID_TAGS: ['style', 'script', 'base', 'meta', 'link', 'object', 'embed'],
  });
}

// Replace what is inside the element whose opening tag contains marker (e.g. data-region="footer").
function replaceInner(html, marker, inner) {
  const at = html.indexOf(marker);
  if (at < 0) return html;
  const open = html.lastIndexOf('<', at);
  const tag = html.slice(open + 1).match(/^[a-z0-9-]+/i)[0];
  const contentStart = html.indexOf('>', at) + 1;
  const tags = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  tags.lastIndex = contentStart;
  let depth = 1;
  for (let m = tags.exec(html); m; m = tags.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(0, contentStart) + '\n' + inner + '\n' + html.slice(m.index);
  }
  return html;
}

// Menu links to the page being built get aria-current (the saved layout is shared, so it has none).
function markCurrent(html, here) {
  return html.replace(/<a\b[^>]*>/g, (tag) => {
    const href = (tag.match(/\shref="([^"]*)"/)?.[1] || '').split('#')[0];
    if (tag.includes('aria-current') || !href || href !== here) return tag;
    return tag.replace(/^<a\b/, '<a aria-current="page"');
  });
}

// A dropdown with no links left becomes a plain menu item again, without its arrow (as tidyMenus in ncl-cms-core.js).
const tidyMenus = (html) => html.replace(
  /<li class="has-submenu">\s*(<a\b[^>]*>)([^<]*?)\s*<svg\b[^>]*>[\s\S]*?<\/svg>\s*<\/a>\s*<ul class="submenu">\s*<\/ul>\s*<\/li>/g,
  (_, open, label) => `<li>${open}${label.trim()}</a></li>`);

function bakeLayout(template, layoutRow, clean, here) {
  if (!layoutRow) return template;
  let html = template;
  for (const name of LAYOUT_REGIONS) {
    const inner = layoutRow.regions?.[name];
    if (typeof inner !== 'string') continue;
    const cleaned = tidyMenus(clean(inner));
    html = replaceInner(html, `data-region="${name}"`, name === 'header' || name === 'menu' ? markCurrent(cleaned, here) : cleaned);
  }
  return html;
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

function renderPage({ file, meta, content, sourcePath, layoutHtml, extraBody = '', stamps = {}, modified }) {
  checkLengths(file, meta);
  const fields = {
    title: escapeAttribute(meta.title),
    description: escapeAttribute(meta.description),
    keywords: escapeAttribute(meta.keywords || ''),
    canonical: urlOf(file),
    shareImage: meta.image || DEFAULT_SHARE_IMAGE,
  };

  // Optional per-page extras: "fonts" (a stylesheet URL), "styles" and "scripts" (arrays of paths),
  // "bodyClass", and "draft" (true keeps the page out of search engines and the sitemap).
  const headExtra = [
    meta.fonts && `<link href="${escapeAttribute(meta.fonts)}" rel="stylesheet">`,
    ...(meta.styles || []).map((href) => `<link rel="stylesheet" href="${escapeAttribute(href)}">`),
    ...(meta.scripts || []).map((src) => `<script src="${escapeAttribute(src)}" type="module"></script>`),
    Object.keys(stamps).length && `<meta name="ncl-cms-baked" content="${escapeAttribute(JSON.stringify(stamps))}">`,
  ]
    .filter(Boolean)
    .join('\n  ');
  fields.headExtra = headExtra;
  // Website editor: the page's key; "cmsLock" for pages whose main content is an app (My membership);
  // data-custom on pages added in the editor.
  fields.page = file.replace(/\.html$/, '');
  fields.cmsLock = (meta.cmsLock ? ' data-cms-lock="main"' : '') + extraBody;
  fields.bodyClass = meta.bodyClass ? ` ${escapeAttribute(meta.bodyClass)}` : '';
  fields.robots = meta.draft
    ? 'noindex, nofollow'
    : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  const html = layoutHtml
    .replace(/\{\{(title|description|keywords|canonical|shareImage|headExtra|bodyClass|robots|page|cmsLock)\}\}/g, (_, key) => fields[key])
    .replace('{{structuredData}}', () => structuredData(file, meta))
    .replace('{{analytics}}', analytics)
    .replace('{{content}}', () => content)
    .replace(` data-nav="${meta.nav}"`, ' aria-current="page"')
    .replace(/ data-nav="[^"]*"/g, '');
  return { html: cleanLinks(html), modified: modified || fs.statSync(sourcePath).mtime.toISOString().slice(0, 10) };
}

async function main() {
  const built = [];
  const published = await loadPublished();
  const rows = published || [];
  const clean = rows.length ? makeCleaner() : null;
  if (rows.length && !clean) console.warn('  ! run npm install first: the website editor content needs the build packages. Building from src only.');
  const cms = clean ? Object.fromEntries(rows.map((row) => [row.path, row])) : {};
  const layoutRow = cms._layout;
  const sourceNames = new Set(fs.readdirSync(pagesDir).filter((name) => name.endsWith('.html')).map((name) => name.replace(/\.html$/, '')));

  const readSource = (file) => {
    const sourcePath = path.join(pagesDir, file);
    const source = fs.readFileSync(sourcePath, 'utf8');
    const match = source.match(META);
    if (!match) throw new Error(`${file}: missing the <!--meta {...} --> comment on line 1`);
    return { sourcePath, meta: JSON.parse(match[1]), content: source.slice(match[0].length).trim() };
  };
  const dateOf = (iso) => iso.slice(0, 10);

  // Pages in src/pages, with any published edits folded in.
  for (const file of [...sourceNames].map((name) => `${name}.html`)) {
    const { sourcePath, meta, content } = readSource(file);
    const key = file.replace(/\.html$/, '');
    const pageRow = meta.cmsLock || key === 'page' || cms[key]?.is_custom ? null : cms[key];
    const stamps = {};
    if (layoutRow && key !== 'page') stamps._layout = layoutRow.published_at;
    let body = content;
    const pageMeta = { ...meta };
    if (pageRow) {
      if (typeof pageRow.regions?.main === 'string') body = replaceInner(content, 'id="main"', clean(pageRow.regions.main));
      if (pageRow.title) pageMeta.title = pageRow.title;
      if (pageRow.description) pageMeta.description = pageRow.description;
      stamps[key] = pageRow.published_at;
    }
    const layoutHtml = key === 'page' ? layout : bakeLayout(layout, layoutRow, clean, file);
    const newest = [layoutRow?.published_at, pageRow?.published_at].filter(Boolean).sort().pop();
    const { html, modified } = renderPage({ file, meta: pageMeta, content: body, sourcePath, layoutHtml, stamps, modified: newest && dateOf(newest) > dateOf(fs.statSync(sourcePath).mtime.toISOString()) ? dateOf(newest) : undefined });
    fs.writeFileSync(path.join(root, file), html);
    if (!meta.draft) built.push({ file, modified });
    console.log(`built ${file}${meta.draft ? ' (draft: noindex, not in sitemap)' : ''}${pageRow ? ' (with editor changes)' : ''}`);
  }

  // Pages added in the website editor: <name>.html, served by the host at /<name>.
  const template = readSource('page.html');
  const written = [];
  for (const row of rows.filter((r) => r.is_custom)) {
    if (!clean || RESERVED.has(row.path) || sourceNames.has(row.path) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(row.path)) {
      if (clean) console.warn(`  ! skipped the editor page "${row.path}": that name is taken`);
      continue;
    }
    const file = `${row.path}.html`;
    customFiles.add(file);
    const name = (row.title || row.path).replace(/ \| Nigerian Community Leeds$/, '');
    const meta = {
      ...template.meta,
      draft: false,
      title: row.title || `${name} | Nigerian Community Leeds`,
      description: row.description || template.meta.description,
      keywords: `${name}, Nigerian Community Leeds`,
      name,
      nav: 'none',
    };
    const content = replaceInner(template.content, 'id="main"', clean(row.regions?.main || ''));
    const stamps = { [row.path]: row.published_at, ...(layoutRow ? { _layout: layoutRow.published_at } : {}) };
    const { html, modified } = renderPage({ file, meta, content, sourcePath: template.sourcePath, layoutHtml: bakeLayout(layout, layoutRow, clean, row.path), extraBody: ' data-custom', stamps, modified: dateOf(row.published_at) });
    fs.writeFileSync(path.join(root, file), html);
    written.push(file);
    built.push({ file, modified });
    console.log(`built ${file} (page added in the website editor)`);
  }

  // Remove pages that were deleted in the editor since the last build (only when the content loaded).
  if (published) {
    let previous = [];
    try { previous = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch { /* first build */ }
    for (const file of previous.filter((f) => !written.includes(f) && /^[a-z0-9-]+\.html$/.test(f))) {
      if (sourceNames.has(file.replace(/\.html$/, ''))) continue;
      fs.rmSync(path.join(root, file), { force: true });
      console.log(`removed ${file} (deleted in the website editor)`);
    }
    fs.writeFileSync(MANIFEST, `${JSON.stringify(written, null, 2)}\n`);
  }

  // 404.html: unknown addresses. Shows a page published in the editor since the last build, or "not found".
  // Addresses are made root-relative because hosts serve it at any depth (/a/b/c).
  {
    const meta = { ...template.meta, draft: true, title: 'Page not found | Nigerian Community Leeds', name: 'Page not found' };
    const { html } = renderPage({ file: '404.html', meta, content: template.content, sourcePath: template.sourcePath, layoutHtml: bakeLayout(layout, layoutRow, clean, '') });
    fs.writeFileSync(path.join(root, '404.html'), html.replace(/(\s(?:href|src)=")(?![a-z][a-z0-9+.-]*:|\/|#)/gi, '$1/'));
    console.log('built 404.html');
  }

  writeSitemapAndRobots(built);
}

function writeSitemapAndRobots(built) {
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${built
  .map(
    ({ file, modified }) => `  <url>
    <loc>${urlOf(file)}</loc>
    <lastmod>${modified}</lastmod>
    <priority>${file === 'index.html' ? '1.0' : '0.8'}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(root, 'sitemap.xml'), sitemap);

const robots = `User-agent: *
Allow: /
Disallow: /src/
Disallow: /admin/
Disallow: /account.html
Disallow: /account
Disallow: /supabase/
Disallow: /scripts/
Disallow: /build.js
Disallow: /node_modules/

Sitemap: ${SITE_URL}/sitemap.xml
`;
fs.writeFileSync(path.join(root, 'robots.txt'), robots);
console.log('built sitemap.xml and robots.txt');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
