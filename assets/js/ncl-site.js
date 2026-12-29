// Live content from the NCL database, on every page:
//   [data-events-feed]   events list (data-when="upcoming" or "past", data-limit)
//   [data-news-feed]     news cards (data-limit), and [data-news-article] for one story (news.html?story=slug)
//   [data-social]        WhatsApp and social links from Settings
//   [data-announcement]  the site-wide notice from Settings
//   form[data-db-form]   welfare, contact and membership forms that save to the database
// Pages keep their built-in content if the database cannot be reached, so nothing breaks.
import { h, rest, settings } from './ncl-core.js?v=2';
import { cleanStory } from './ncl-cms-core.js?v=7';
import { readAnswers, renderForm } from './ncl-forms.js?v=4';
import { eventCover } from './ncl-covers.js?v=2';

const ICONS = {
  pin: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  tag: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12 12 20l-8-8V4h8z"/><circle cx="8.5" cy="8.5" r="1.5"/></svg>',
  arrow: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
  link: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  mail: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  facebook: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/></svg>',
  user: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  calendar: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  clock: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  share: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg>',
  search: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  camera: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  whatsapp: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.6-1.8-.9-.8.8a4 4 0 0 1-2.2-2.2l.8-.8-.9-1.8z"/></svg>',
};
const icon = (name) => h('span', { class: 'icon-wrap', html: ICONS[name] });

const LONDON = 'Europe/London';
const NEWS_LOGO = 'https://nigerialeeds.org.uk/wp-content/uploads/2013/03/logo-e1364282303320.png';
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: LONDON });
const longDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: LONDON });
export const formatDay = (iso) => dayFormat.format(new Date(iso));
export const formatLongDay = (iso) => longDay.format(new Date(iso));

const isExternal = (url) => /^https?:\/\//.test(url) && !url.startsWith(location.origin);
const linkAttrs = (url) => (isExternal(url) ? { href: url, target: '_blank', rel: 'noopener noreferrer' } : { href: url });

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

const dayNumber = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: LONDON });
const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: LONDON });
const fullDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: LONDON });
const sameDay = (a, b) => longDay.format(new Date(a)) === longDay.format(new Date(b));

function eventWhen(event) {
  if (!event.starts_at) return event.date_label || 'Date to be announced';
  if (event.ends_at && !sameDay(event.starts_at, event.ends_at)) return `${formatLongDay(event.starts_at)} to ${formatLongDay(event.ends_at)}`;
  return fullDay.format(new Date(event.starts_at));
}

// Homepage: one event as a row with the date, the details and the buttons.
function eventItem(event) {
  const date = event.starts_at ? formatDay(event.starts_at) : event.date_label;
  const meta = [
    event.venue && h('li', {}, icon('pin'), event.venue),
    event.price_text && h('li', {}, icon('tag'), event.price_text),
  ].filter(Boolean);
  const actions = [
    event.booking_url && h('a', { class: 'happening__btn happening__btn--primary', ...linkAttrs(event.booking_url) }, event.booking_label || 'Find out more'),
    event.more_url && h('a', { class: 'happening__link', ...linkAttrs(event.more_url) }, event.more_label || 'More'),
  ].filter(Boolean);

  return h('li', { class: 'happening', id: `event-${event.slug}` },
    h('p', { class: 'happening__date' },
      h('span', { class: 'happening__big' }, date || 'Date to be announced'),
      event.time_label && h('span', { class: 'happening__small' }, event.time_label)),
    h('div', { class: 'happening__body' },
      event.category && h('p', { class: 'happening__tag' }, event.category),
      h('h3', { class: 'happening__title' }, event.title),
      event.summary && h('p', { class: 'happening__text' }, event.summary),
      meta.length > 0 && h('ul', { class: 'happening__meta' }, meta)),
    actions.length > 0 && h('div', { class: 'happening__actions' }, actions));
}

const eventHref = (slug) => `events.html?event=${encodeURIComponent(slug)}`;
const eventPhoto = (event) => eventCover(event);

// Events page: one event as a card with a photo, a date tag, the details and a button.
function eventCard(event, { past = false } = {}) {
  const href = eventHref(event.slug);
  const badge = event.starts_at
    ? h('span', { class: 'happening__badge' },
      h('span', { class: 'happening__day' }, dayNumber.format(new Date(event.starts_at))),
      h('span', { class: 'happening__month' }, monthYear.format(new Date(event.starts_at))))
    : h('span', { class: 'happening__badge happening__badge--text' }, event.date_label || 'Date to be announced');
  // Without a fixed date, the tag on the photo already shows the date text, so only the time is repeated here.
  const when = event.starts_at ? [eventWhen(event), event.time_label].filter(Boolean).join(', ') : event.time_label;
  const meta = [
    when && h('li', {}, icon(event.starts_at ? 'calendar' : 'clock'), when),
    event.venue && h('li', {}, icon('pin'), event.venue),
    event.price_text && h('li', {}, icon('tag'), event.price_text),
  ].filter(Boolean);
  const actions = past ? [] : [
    event.booking_url
      ? h('a', { class: 'happening__btn happening__btn--primary', ...linkAttrs(event.booking_url) }, event.booking_label || 'Find out more')
      : h('a', { class: 'happening__btn happening__btn--primary', href: 'contact.html' }, 'Ask about this event'),
    event.more_url && h('a', { class: 'happening__link', ...linkAttrs(event.more_url) }, event.more_label || 'More'),
  ].filter(Boolean);

  return h('li', { class: `happening happening--card${past ? ' happening--past' : ''}`, id: `event-${event.slug}` },
    h('a', { class: 'happening__media', href, tabindex: '-1', 'aria-hidden': 'true' },
      h('img', { src: eventPhoto(event), alt: '', loading: 'lazy' }),
      badge,
      past && h('span', { class: 'happening__flag' }, 'Past event')),
    h('div', { class: 'happening__body' },
      event.category && h('p', { class: 'happening__tag' }, event.category),
      h('h3', { class: 'happening__title' }, h('a', { href }, event.title)),
      event.summary && h('p', { class: 'happening__text' }, event.summary),
      meta.length > 0 && h('ul', { class: 'happening__meta' }, meta)),
    actions.length > 0 && h('div', { class: 'happening__actions' }, actions));
}

async function loadEvents(list) {
  if (new URLSearchParams(location.search).get('event') && list.classList.contains('happenings--cards')) return;
  const when = list.dataset.when || 'upcoming';
  const cards = list.classList.contains('happenings--cards');
  const past = when === 'past';
  const limit = Number(list.dataset.limit) || 50;
  const now = new Date().toISOString();
  const query =
    past
      ? `is_ongoing=eq.false&starts_at=lt.${now}&order=starts_at.desc`
      : `or=(is_ongoing.eq.true,starts_at.is.null,ends_at.gte.${now},and(ends_at.is.null,starts_at.gte.${now}))&order=sort_order.asc,starts_at.asc.nullslast`;
  const category = cards ? new URLSearchParams(location.search).get('category') : null;
  const fetchLimit = cards && !past ? 200 : limit;
  const rows = await rest(`/rest/v1/events?select=*&${query}${category ? `&category=eq.${encodeURIComponent(category)}` : ''}&limit=${fetchLimit}`);
  // Past events whose end date is still ahead are running now, so they belong in upcoming.
  const shown = past ? rows.filter((row) => !row.ends_at || row.ends_at < now) : rows;
  if (!shown.length) return;
  if (category && !past) list.before(h('p', { class: 'news-filter' }, h('span', {}, `Events in ${category}`), h('a', { href: 'events.html' }, 'Show all events')));
  if (!cards) {
    list.replaceChildren(...shown.slice(0, limit).map((row) => eventItem(row)));
    list.dataset.live = '';
    return;
  }
  if (past) {
    list.replaceChildren(...shown.slice(0, limit).map((row) => eventCard(row, { past: true })));
    list.dataset.live = '';
    return;
  }
  const pageSize = Number(list.dataset.pageSize) || 9;
  if (shown.length <= pageSize) {
    list.replaceChildren(...shown.map((row) => eventCard(row)));
    list.dataset.live = '';
    return;
  }
  let page = 1;
  const pages = Math.ceil(shown.length / pageSize);
  list.parentElement.querySelector('.events-pager')?.remove();
  const nums = h('div', { class: 'events-pager__nums' });
  const status = h('p', { class: 'events-pager__status', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'events-pager__btn events-pager__nav', 'aria-label': 'Previous page' }, 'Previous');
  const next = h('button', { type: 'button', class: 'events-pager__btn events-pager__nav', 'aria-label': 'Next page' }, 'Next');
  const pager = h('nav', { class: 'events-pager', 'aria-label': 'Events pages' }, prev, nums, next, status);
  const scrollToList = () => {
    const top = list.getBoundingClientRect().top + window.scrollY - 110;
    window.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const draw = (nextPage, { move = false } = {}) => {
    page = Math.min(Math.max(1, nextPage), pages);
    const from = (page - 1) * pageSize;
    list.replaceChildren(...shown.slice(from, from + pageSize).map((row) => eventCard(row)));
    prev.disabled = page === 1;
    next.disabled = page === pages;
    nums.replaceChildren(...Array.from({ length: pages }, (_, i) => {
      const button = h('button', { type: 'button', class: 'events-pager__btn', 'aria-label': `Page ${i + 1}` }, String(i + 1));
      if (i + 1 === page) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => {
        draw(i + 1, { move: true });
        nums.querySelector('[aria-current]')?.focus({ preventScroll: true });
      });
      return button;
    }));
    status.textContent = `Showing ${from + 1}–${Math.min(from + pageSize, shown.length)} of ${shown.length} events`;
    if (move) scrollToList();
  };
  prev.addEventListener('click', () => {
    draw(page - 1, { move: true });
    nums.querySelector('[aria-current]')?.focus({ preventScroll: true });
  });
  next.addEventListener('click', () => {
    draw(page + 1, { move: true });
    nums.querySelector('[aria-current]')?.focus({ preventScroll: true });
  });
  list.after(pager);
  draw(1);
  list.dataset.live = '';
}

// ---------------------------------------------------------------------------
// One event (events.html?event=slug): photo with a details card, the write-up, gallery and a sidebar.
// Laid out like the YCIE event page. An event with its own website (event_site_url) links to it.
// ---------------------------------------------------------------------------

const icsText = (text) => String(text || '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
const icsTime = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function calendarLink(event) {
  if (!event.starts_at) return null;
  const end = event.ends_at || new Date(new Date(event.starts_at).getTime() + 2 * 3600 * 1000).toISOString();
  const file = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nigerian Community Leeds//Events//EN', 'BEGIN:VEVENT',
    `UID:${event.slug}@nigerialeeds.org.uk`, `DTSTAMP:${icsTime(new Date().toISOString())}`,
    `DTSTART:${icsTime(event.starts_at)}`, `DTEND:${icsTime(end)}`, `SUMMARY:${icsText(event.title)}`,
    event.venue && `LOCATION:${icsText(event.venue)}`, event.summary && `DESCRIPTION:${icsText(event.summary)}`,
    `URL:${location.href}`, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  return h('a', { class: 'happening__link', href: `data:text/calendar;charset=utf-8,${encodeURIComponent(file)}`, download: `${event.slug}.ics` }, icon('calendar'), 'Add to calendar');
}

function eventFacts(event) {
  const time = event.starts_at && event.time_label ? event.time_label : (event.starts_at ? '' : event.time_label);
  const fact = (name, label, value) => value && h('div', { class: 'event-fact' }, icon(name), h('dl', {}, h('dt', {}, label), h('dd', {}, value)));
  return [
    fact('calendar', 'Date', eventWhen(event)),
    fact('clock', 'Time', time),
    fact('pin', 'Venue', event.venue),
    fact('tag', 'Entry', event.price_text),
  ].filter(Boolean);
}

async function loadEventPage() {
  const slug = new URLSearchParams(location.search).get('event');
  const main = document.querySelector('main');
  if (!slug || !main) return;
  const banner = main.querySelector('.banner');
  const wrap = h('section', { class: 'event-page', 'aria-live': 'polite' }, h('div', { class: 'container' }));
  [...main.children].forEach((section) => { if (section !== banner) section.hidden = true; });
  (banner ?? main.firstChild)?.after(wrap);
  const box = wrap.firstChild;

  const [rows, all] = await Promise.all([
    rest(`/rest/v1/events?select=*&slug=eq.${encodeURIComponent(slug)}&limit=1`).catch(() => []),
    rest('/rest/v1/events?select=slug,title,category,starts_at,ends_at,date_label,is_ongoing,image_url&order=sort_order.asc,starts_at.desc.nullslast&limit=100').catch(() => []),
  ]);
  const event = rows[0];
  if (!event) {
    box.replaceChildren(h('h2', { class: 'heading' }, 'Event not found'),
      h('p', { class: 'prose' }, 'It may have been moved or taken down. ', h('a', { href: 'events.html' }, 'See all events'), '.'));
    return;
  }

  const now = new Date().toISOString();
  const past = !event.is_ongoing && event.starts_at && (event.ends_at || event.starts_at) < now;
  document.title = `${event.title} | Nigerian Community Leeds`;
  setMeta('meta[name="description"]', 'content', event.summary);
  setMeta('meta[property="og:title"]', 'content', event.title);
  setMeta('meta[property="og:description"]', 'content', event.summary);
  setMeta('meta[property="og:image"]', 'content', new URL(eventPhoto(event), location.href).href);

  if (banner) {
    const image = banner.querySelector('.banner__image');
    if (image) image.src = eventPhoto(event);
    const title = banner.querySelector('.banner__title');
    if (title) title.textContent = event.title;
    const crumbs = banner.querySelector('.crumbs');
    crumbs?.replaceChildren(
      h('li', {}, h('a', { href: 'index.html' }, 'Home')),
      h('li', {}, h('a', { href: 'events.html' }, 'Events')),
      h('li', { 'aria-current': 'page' }, event.title));
  }

  const body = h('div', { class: 'article__body', html: event.body ? await cleanStory(event.body) : '' });
  body.querySelectorAll('a[href^="http"]').forEach((a) => { if (isExternal(a.href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } });
  pairFigures(body);

  const actions = [
    event.event_site_url && h('a', { class: 'happening__btn happening__btn--primary', href: event.event_site_url, target: '_blank', rel: 'noopener' }, 'Visit the event website'),
    !past && event.booking_url && h('a', { class: `happening__btn ${event.event_site_url ? 'happening__btn--outline' : 'happening__btn--primary'}`, ...linkAttrs(event.booking_url) }, event.booking_label || 'Find out more'),
    !past && !event.booking_url && !event.event_site_url && h('a', { class: 'happening__btn happening__btn--primary', href: 'contact.html' }, 'Ask about this event'),
    event.more_url && h('a', { class: 'happening__link', ...linkAttrs(event.more_url) }, event.more_label || 'More'),
    !past && calendarLink(event),
  ].filter(Boolean);

  const album = (await rest(`/rest/v1/albums?select=slug,title,photos&event_id=eq.${event.id}&limit=1`).catch(() => []))[0];
  const gallery = album?.photos?.length ? album.photos : (event.gallery || []).filter((url) => /^https:\/\//.test(url));
  const counts = new Map();
  all.forEach((row) => row.category && counts.set(row.category, (counts.get(row.category) || 0) + 1));
  const upcoming = all.filter((row) => row.slug !== event.slug && (row.is_ongoing || !row.starts_at || (row.ends_at || row.starts_at) >= now)).slice(0, 3);

  box.replaceChildren(h('div', { class: 'event-layout' },
    h('div', { class: 'event-main' },
      h('a', { class: 'arrow-link arrow-link--back', href: 'events.html' }, icon('arrow'), 'All events'),
      h('figure', { class: 'event-hero' },
        h('img', { src: eventPhoto(event), alt: event.image_url ? event.image_alt || '' : '' }),
        past && h('span', { class: 'happening__flag' }, 'Past event')),
      h('div', { class: 'event-card' },
        event.category && h('p', { class: 'happening__tag' }, event.category),
        h('h2', { class: 'event-card__title' }, event.title),
        h('div', { class: 'event-card__facts' }, eventFacts(event)),
        actions.length > 0 && h('div', { class: 'event-card__actions' }, actions)),
      event.summary && h('p', { class: 'article__lede event-lede' }, event.summary),
      event.body && body,
      gallery.length > 0 && h('section', { class: 'event-gallery', 'aria-labelledby': 'event-gallery-title' },
        h('div', { class: 'event-gallery__head' },
          h('h2', { class: 'event-gallery__title', id: 'event-gallery-title' }, past ? 'Photos from the day' : 'Photos'),
          album && h('a', { class: 'arrow-link', href: albumHref(album.slug) }, 'Open the album', icon('arrow'))),
        photoGrid(gallery.slice(0, 12), event.title)),
      h('footer', { class: 'article__foot' }, shareLinks(event.title))),
    h('aside', { class: 'story-side', 'aria-label': 'More from NCL events' },
      counts.size > 0 && sideBlock('Categories',
        h('ul', { class: 'side-cats' }, [...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([name, count]) =>
          h('li', {}, h('a', { href: `events.html?category=${encodeURIComponent(name)}` }, h('span', {}, name), h('span', { class: 'side-cats__count' }, `(${count})`)))))),
      upcoming.length > 0 && sideBlock('More events',
        h('ul', { class: 'side-recent' }, upcoming.map((row) =>
          h('li', {},
            h('a', { class: 'side-recent__thumb', href: eventHref(row.slug), tabindex: '-1', 'aria-hidden': 'true' }, h('img', { src: eventPhoto(row), alt: '', loading: 'lazy' })),
            h('div', {},
              h('a', { class: 'side-recent__title', href: eventHref(row.slug) }, row.title),
              h('span', { class: 'side-recent__when' }, row.starts_at ? formatLongDay(row.starts_at) : row.date_label || 'Date to be announced')))))),
      h('section', { class: 'side-join' },
        h('img', { class: 'side-about__logo', src: NEWS_LOGO, alt: '' }),
        h('h2', { class: 'side-join__title' }, 'Become a Member'),
        h('p', {}, 'Join Nigerian Community Leeds and be part of what we do.'),
        h('a', { class: 'side-join__btn', href: 'membership.html' }, 'Sign up')))));
}

// ---------------------------------------------------------------------------
// News: a card grid (news.html and the homepage) and one story with a sidebar (news.html?story=slug)
// ---------------------------------------------------------------------------

const NEWS_FIELDS = 'slug,title,summary,image_url,image_alt,published_at,category,author,tags';
const storyHref = (slug) => `news.html?story=${encodeURIComponent(slug)}`;
const newsHref = (key, value) => `news.html?${key}=${encodeURIComponent(value)}`;
const byline = (story) => `By ${story.author || 'NCL'}`;
const pill = (text, href, extra = '') => h('a', { class: `pill${extra}`, href }, text);
const plainQuery = (text) => text.replace(/[,()"*\\%]/g, ' ').trim().slice(0, 80);

async function shareStory(title, url, button) {
  if (navigator.share) {
    try { await navigator.share({ title, url }); } catch { /* closed by the visitor */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    button.dataset.done = 'Link copied';
    setTimeout(() => delete button.dataset.done, 2000);
  } catch {
    prompt('Copy this link:', url);
  }
}

function newsCard(story) {
  const href = storyHref(story.slug);
  const share = h('button', { class: 'story__share', type: 'button', 'aria-label': `Share â€œ${story.title}â€`, title: 'Share' }, icon('share'));
  share.addEventListener('click', () => shareStory(story.title, new URL(href, location.href).href, share));
  const tag = story.category
    ? pill(story.category, newsHref('category', story.category), ' story__pill')
    : h('span', { class: 'pill story__pill' }, 'News');
  return h('li', { class: 'story' },
    h('div', { class: 'story__media' },
      h('a', { class: 'story__media-link', href, tabindex: '-1', 'aria-hidden': 'true' },
        story.image_url
          ? h('img', { src: story.image_url, alt: '', loading: 'lazy' })
          : h('span', { class: 'story__blank' }, h('img', { src: NEWS_LOGO, alt: '', loading: 'lazy' })))),
    h('div', { class: 'story__body' },
      tag,
      h('p', { class: 'story__date' }, h('time', { datetime: story.published_at }, formatLongDay(story.published_at))),
      h('h3', { class: 'story__title' }, h('a', { href }, story.title)),
      story.summary && h('p', { class: 'story__summary' }, story.summary),
      h('a', { class: 'story__cta', href }, 'Read more')),
    h('div', { class: 'story__foot' },
      h('span', { class: 'story__by' }, icon('user'), byline(story)),
      share));
}

async function loadNews(list) {
  const inListing = Boolean(list.closest('[data-news-listing]'));
  const params = new URLSearchParams(location.search);
  const filter = inListing && (
    (params.get('category') && { key: 'category', label: `Stories in ${params.get('category')}`, query: `&category=eq.${encodeURIComponent(params.get('category'))}` })
    || (params.get('tag') && { key: 'tag', label: `Stories tagged ${params.get('tag')}`, query: `&tags=cs.${encodeURIComponent(`{"${params.get('tag').replace(/["\\{}]/g, '')}"}`)}` })
    || (plainQuery(params.get('q') || '') && { key: 'q', label: `Search results for â€œ${plainQuery(params.get('q'))}â€`, query: `&or=${encodeURIComponent(`(title.ilike."*${plainQuery(params.get('q'))}*",summary.ilike."*${plainQuery(params.get('q'))}*",body.ilike."*${plainQuery(params.get('q'))}*")`)}` }));
  const pageSize = Number(list.dataset.limit) || 9;
  const empty = list.parentElement.querySelector('[data-news-empty]');
  let offset = 0;

  if (filter) {
    list.before(h('p', { class: 'news-filter' }, h('span', {}, filter.label), h('a', { href: 'news.html' }, 'Show all news')));
    if (empty) empty.replaceChildren('No stories match. ', h('a', { href: 'news.html' }, 'Show all news'), '.');
  }

  const more = h('button', { class: 'news-more', type: 'button', hidden: true }, 'Load more stories');
  if (inListing) list.after(h('p', { class: 'news-more-wrap' }, more));

  async function page() {
    const rows = await rest(`/rest/v1/news?select=${NEWS_FIELDS}${filter ? filter.query : ''}&order=published_at.desc&limit=${pageSize + 1}&offset=${offset}`);
    const shown = rows.slice(0, pageSize);
    offset += shown.length;
    more.hidden = !inListing || rows.length <= pageSize;
    return shown;
  }

  const first = await page();
  if (!first.length) {
    if (empty) empty.hidden = false;
    return;
  }
  list.replaceChildren(...first.map(newsCard));
  list.hidden = false;
  list.closest('[data-latest]')?.removeAttribute('hidden');
  if (empty) empty.hidden = true;
  more.addEventListener('click', async () => {
    more.disabled = true;
    try {
      const rows = await page();
      const cards = rows.map(newsCard);
      list.append(...cards);
      cards[0]?.querySelector('.story__title a')?.focus();
    } finally {
      more.disabled = false;
    }
  });
}

function shareLinks(title) {
  const url = location.href;
  const copy = h('button', { class: 'share__btn', type: 'button', 'aria-label': 'Copy link', title: 'Copy link' }, icon('link'));
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      copy.dataset.done = 'Link copied';
      setTimeout(() => delete copy.dataset.done, 2000);
    } catch { prompt('Copy this link:', url); }
  });
  const link = (name, label, href, external = true) => h('a', { class: 'share__btn', href, 'aria-label': label, title: label, ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, icon(name));
  return h('div', { class: 'share' },
    h('span', { class: 'share__label' }, 'Share'),
    link('whatsapp', 'Share on WhatsApp', `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`),
    link('facebook', 'Share on Facebook', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`),
    link('mail', 'Share by email', `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`, false),
    copy);
}

const setMeta = (selector, attr, value) => { if (value) document.querySelector(selector)?.setAttribute(attr, value); };
const readingTime = (html) => {
  const words = html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
};

// Two photos in a row sit side by side, like a small gallery.
function pairFigures(body) {
  for (const figure of [...body.querySelectorAll(':scope > figure')]) {
    if (figure.parentElement !== body) continue;
    const next = figure.nextElementSibling;
    if (next?.tagName !== 'FIGURE') continue;
    const pair = h('div', { class: 'article__pair' });
    figure.before(pair);
    pair.append(figure, next);
  }
}

function storyHero(story, minutes) {
  const banner = document.querySelector('main .banner');
  if (!banner) return;
  banner.classList.add('banner--story');
  const image = banner.querySelector('.banner__image');
  if (image && story.image_url) image.src = story.image_url;
  const title = banner.querySelector('.banner__title') ?? h('h1', { class: 'banner__title' });
  title.textContent = story.title;
  banner.querySelector('.container')?.replaceChildren(
    story.category && pill(story.category, newsHref('category', story.category)),
    title,
    h('div', { class: 'story-meta' },
      h('ul', { class: 'story-meta__list' },
        h('li', {}, icon('user'), byline(story)),
        h('li', {}, icon('calendar'), h('time', { datetime: story.published_at }, formatLongDay(story.published_at)))),
      h('p', { class: 'story-meta__read' }, icon('clock'), `${minutes} min read`)));
}

function sideBlock(title, ...children) {
  return h('section', { class: 'side-block' }, h('h2', { class: 'side-block__title' }, title), ...children);
}

function newsSidebar(all, current) {
  const others = all.filter((row) => row.slug !== current.slug);
  const counts = new Map();
  all.forEach((row) => row.category && counts.set(row.category, (counts.get(row.category) || 0) + 1));
  const tags = [...new Set(all.flatMap((row) => row.tags || []))].slice(0, 16);
  const photos = others.filter((row) => row.image_url).slice(0, 6);
  const search = h('form', { class: 'side-search', action: 'news.html', role: 'search' },
    h('label', { class: 'visually-hidden', for: 'news-search' }, 'Search news'),
    h('input', { id: 'news-search', name: 'q', type: 'search', placeholder: 'Search news', maxlength: 80 }),
    h('button', { type: 'submit', 'aria-label': 'Search' }, icon('search')));

  return h('aside', { class: 'story-side', 'aria-label': 'More from NCL news' },
    h('section', { class: 'side-about' },
      h('img', { class: 'side-about__logo', src: NEWS_LOGO, alt: '' }),
      h('h2', { class: 'side-about__title' }, 'Nigerian Community Leeds'),
      h('p', {}, 'Community cohesion, peace and unity for Nigerians in and around Leeds.'),
      h('a', { class: 'arrow-link', href: 'about.html' }, 'About us', icon('arrow'))),
    search,
    counts.size > 0 && sideBlock('Categories',
      h('ul', { class: 'side-cats' }, [...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([name, count]) =>
        h('li', {}, h('a', { href: newsHref('category', name) }, h('span', {}, name), h('span', { class: 'side-cats__count' }, `(${count})`)))))),
    others.length > 0 && sideBlock('Recent news',
      h('ul', { class: 'side-recent' }, others.slice(0, 3).map((row) =>
        h('li', {},
          h('a', { class: 'side-recent__thumb', href: storyHref(row.slug), tabindex: '-1', 'aria-hidden': 'true' },
            row.image_url ? h('img', { src: row.image_url, alt: '', loading: 'lazy' }) : h('span', { class: 'story__blank' }, h('img', { src: NEWS_LOGO, alt: '' }))),
          h('div', {},
            h('a', { class: 'side-recent__title', href: storyHref(row.slug) }, row.title),
            h('time', { datetime: row.published_at }, formatLongDay(row.published_at))))))),
    tags.length > 0 && sideBlock('Tags', h('ul', { class: 'pills' }, tags.map((tag) => h('li', {}, pill(tag, newsHref('tag', tag), ' pill--outline'))))),
    photos.length > 0 && sideBlock('Photos',
      h('ul', { class: 'side-gallery' }, photos.map((row) => h('li', {},
        h('a', { href: storyHref(row.slug), 'aria-label': row.title }, h('img', { src: row.image_url, alt: '', loading: 'lazy' })))))));
}

async function loadArticle(container) {
  const slug = new URLSearchParams(location.search).get('story');
  if (!slug) return;
  const listing = document.querySelector('[data-news-listing]');
  const [rows, all] = await Promise.all([
    rest(`/rest/v1/news?select=*&slug=eq.${encodeURIComponent(slug)}&limit=1`).catch(() => []),
    rest(`/rest/v1/news?select=${NEWS_FIELDS}&order=published_at.desc&limit=100`).catch(() => []),
  ]);
  const story = rows[0];
  if (listing) listing.hidden = true;
  container.hidden = false;

  if (!story) {
    container.replaceChildren(
      h('h2', { class: 'heading' }, 'Story not found'),
      h('p', { class: 'prose' }, 'It may have been moved or taken down. ', h('a', { href: 'news.html' }, 'See all news'), '.'));
    return;
  }

  document.title = `${story.title} | Nigerian Community Leeds`;
  setMeta('meta[name="description"]', 'content', story.summary);
  setMeta('meta[property="og:title"]', 'content', story.title);
  setMeta('meta[property="og:description"]', 'content', story.summary);
  setMeta('meta[property="og:image"]', 'content', story.image_url);
  const html = await cleanStory(story.body);
  const minutes = readingTime(html);
  storyHero(story, minutes);

  const body = h('div', { class: 'article__body', html });
  pairFigures(body);
  body.querySelectorAll('a[href^="http"]').forEach((a) => { if (isExternal(a.href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } });
  body.querySelectorAll('img').forEach((img) => img.setAttribute('loading', 'lazy'));
  const first = body.firstElementChild;
  // A large first letter in a green circle, like a magazine.
  const walker = first?.tagName === 'P' ? document.createTreeWalker(first, NodeFilter.SHOW_TEXT) : null;
  let text = walker?.nextNode();
  while (text && !text.textContent.trim()) text = walker.nextNode();
  if (text && text.parentNode === first && /^\s*[A-Za-z]/.test(text.textContent)) {
    const trimmed = text.textContent.replace(/^\s+/, '');
    text.textContent = trimmed.slice(1);
    text.before(h('span', { class: 'dropcap' }, trimmed[0]));
    first.classList.add('has-dropcap');
  }

  container.classList.add('article--story');
  container.replaceChildren(
    h('div', { class: 'story-main' },
      h('a', { class: 'arrow-link arrow-link--back', href: 'news.html' }, icon('arrow'), 'All news'),
      story.summary && h('p', { class: 'article__lede' }, story.summary),
      body,
      h('footer', { class: 'article__foot' },
        (story.tags || []).length > 0 && h('ul', { class: 'pills', 'aria-label': 'Tags' }, story.tags.map((tag) => h('li', {}, pill(tag, newsHref('tag', tag), ' pill--outline')))),
        shareLinks(story.title))),
    newsSidebar(all, story));
  container.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Settings: social links, WhatsApp, announcement
// ---------------------------------------------------------------------------

const SOCIAL = [
  ['whatsapp_group_url', 'WhatsApp community'],
  ['facebook_url', 'Facebook'],
  ['instagram_url', 'Instagram'],
  ['x_url', 'X'],
  ['youtube_url', 'YouTube'],
  ['tiktok_url', 'TikTok'],
  ['linkedin_url', 'LinkedIn'],
];

async function loadSettings() {
  const targets = document.querySelectorAll('[data-social], [data-announcement], [data-whatsapp-chat]');
  if (!targets.length) return;
  const values = await settings();

  const links = [];
  if (/^\d{8,15}$/.test(values.whatsapp_number || '')) {
    links.push(h('a', { href: `https://wa.me/${values.whatsapp_number}`, target: '_blank', rel: 'noopener noreferrer' }, 'Chat on WhatsApp'));
  }
  for (const [key, label] of SOCIAL) {
    if (/^https:\/\//.test(values[key] || '')) links.push(h('a', { href: values[key], target: '_blank', rel: 'noopener noreferrer' }, label));
  }
  document.querySelectorAll('[data-social]').forEach((list) => {
    if (!links.length) return;
    list.replaceChildren(...links.map((link) => h('li', {}, link.cloneNode(true))));
    list.closest('[data-social-wrap]')?.removeAttribute('hidden');
  });

  document.querySelectorAll('[data-whatsapp-chat]').forEach((link) => {
    if (!/^\d{8,15}$/.test(values.whatsapp_number || '')) return;
    link.href = `https://wa.me/${values.whatsapp_number}`;
    link.hidden = false;
  });

  const notice = document.querySelector('[data-announcement]');
  if (notice && values.announcement) {
    notice.querySelector('[data-announcement-text]').textContent = values.announcement;
    notice.hidden = false;
  }
}

// ---------------------------------------------------------------------------
// Forms that save to the database
// ---------------------------------------------------------------------------

function setStatus(form, kind, message) {
  const status = form.querySelector('[data-form-status]');
  status.className = `form-status form-status--${kind}`;
  status.textContent = message;
  status.hidden = false;
  if (kind !== 'busy') status.focus?.();
}

const value = (form, name) => (form.elements[name]?.value ?? '').trim();
const checked = (form, name) => Boolean(form.elements[name]?.checked);

const FORMS = {
  async welfare(form) {
    if (!value(form, 'email') && !value(form, 'phone')) {
      form.elements.email.focus();
      throw new Error('Please give an email address or a phone number so we can reply.');
    }
    await rest('/rest/v1/welfare_enquiries', {
      method: 'POST',
      prefer: 'return=minimal',
      body: {
        name: value(form, 'name'),
        email: value(form, 'email'),
        phone: value(form, 'phone'),
        preferred_contact: value(form, 'preferred_contact') || 'email',
        topic: value(form, 'topic'),
        message: value(form, 'message'),
        consent: checked(form, 'consent'),
      },
    });
    return 'Thank you. Your enquiry has reached our welfare team, who will contact you as soon as they can.';
  },

  async contact(form) {
    await rest('/rest/v1/contact_messages', {
      method: 'POST',
      prefer: 'return=minimal',
      body: { name: value(form, 'name'), email: value(form, 'email'), subject: value(form, 'subject'), message: value(form, 'message') },
    });
    return 'Thank you. Your message has been sent and we will reply by email.';
  },

  async member(form) {
    if (form.builderForm) {
      const answers = readAnswers(form, form.builderForm.fields);
      await rest('/rest/v1/rpc/submit_form', { method: 'POST', body: { p_slug: form.builderForm.slug, p_answers: answers } });
      return afterRegistration(String(answers.email || '').toLowerCase());
    }
    const email = value(form, 'email').toLowerCase();
    await rest('/rest/v1/rpc/register_member', {
      method: 'POST',
      body: {
        p_first_name: value(form, 'first_name'),
        p_last_name: value(form, 'last_name'),
        p_email: email,
        p_phone: value(form, 'phone'),
        p_gender: value(form, 'gender'),
        p_age_range: value(form, 'age_range'),
        p_occupation: value(form, 'occupation'),
        p_address_line1: value(form, 'address_line1'),
        p_address_line2: value(form, 'address_line2'),
        p_city: value(form, 'city'),
        p_postcode: value(form, 'postcode'),
        p_plan_id: value(form, 'plan_id'),
        p_connection: value(form, 'connection'),
        p_consent_updates: checked(form, 'consent_updates'),
        p_privacy_accepted: checked(form, 'privacy'),
      },
    });
    return afterRegistration(email);
  },
};

// There is no member sign-in: registering is the end of the journey, and NCL follows up about dues.
async function afterRegistration() {
  return 'We have your details. We will tell you how to pay your membership dues.';
}

const activePlans = () => rest('/rest/v1/membership_plans?select=id,name&is_active=eq.true&order=sort_order');

// form.html?f=slug: a form made in the admin form builder.
async function loadFormPage(container) {
  const slug = new URLSearchParams(location.search).get('f');
  const show = (...nodes) => { container.replaceChildren(...nodes); container.hidden = false; };
  if (!slug) {
    show(h('h2', { class: 'heading' }, 'Form not found'), h('p', { class: 'prose' }, 'Check the link you were given, or ', h('a', { href: 'contact.html' }, 'contact us'), '.'));
    return;
  }
  const [rows, plans] = await Promise.all([
    rest(`/rest/v1/forms?select=slug,title,description,fields,submit_label,success_message,status,kind&slug=eq.${encodeURIComponent(slug)}&limit=1`),
    activePlans().catch(() => []),
  ]);
  const def = rows[0];
  if (!def) {
    show(h('h2', { class: 'heading' }, 'Form not found'), h('p', { class: 'prose' }, 'It may have been taken down. ', h('a', { href: 'contact.html' }, 'Contact us'), ' if you need help.'));
    return;
  }
  if (def.kind === 'membership') { location.replace('join.html'); return; }
  document.title = `${def.title} | Nigerian Community Leeds`;
  document.querySelector('main .banner__title')?.replaceChildren(def.title);
  document.querySelector('main .crumbs li[aria-current]')?.replaceChildren(def.title);
  show(formCard(def, plans, 'f'));
}

// A form from the admin form builder, ready to fill in. prefix keeps ids apart when a page has more than one form.
function formCard(def, plans, prefix) {
  if (def.status === 'closed') {
    return h('div', { class: 'form-card' }, h('h2', { class: 'form-card__title' }, def.title), h('p', { class: 'prose' }, 'This form is closed and is no longer taking answers. ', h('a', { href: 'contact.html' }, 'Contact us'), ' if you have a question.'));
  }
  const status = h('p', { class: 'form-status', 'data-form-status': '', role: 'status', tabindex: '-1', hidden: true });
  const button = h('button', { class: 'button button--green button--caps button--block', type: 'submit' }, def.submit_label || 'Send');
  const form = h('form', { class: 'form-card', novalidate: true, 'aria-labelledby': `${prefix}-title` },
    h('h2', { class: 'form-card__title', id: `${prefix}-title` }, def.title),
    def.description && h('p', { class: 'form-card__intro' }, def.description),
    def.fields.some((field) => field.required) && h('p', { class: 'message__note' }, 'Required questions are marked *'),
    renderForm(def.fields, { prefix, plans }),
    h('div', { class: 'visually-hidden', 'aria-hidden': 'true' }, h('label', { for: `${prefix}-website` }, 'Leave this empty'), h('input', { id: `${prefix}-website`, name: 'website', type: 'text', tabindex: '-1', autocomplete: 'off' })),
    button, status);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.elements.website.value) return; // filled in only by spam robots
    for (const set of form.querySelectorAll('.form-choices')) {
      const field = def.fields.find((f) => f.id === set.dataset.field);
      if (field?.type === 'checkboxes' && field.required && !set.querySelector('input:checked')) {
        setStatus(form, 'error', `Please answer: ${field.label}`);
        set.querySelector('input')?.focus();
        return;
      }
    }
    if (!form.reportValidity()) return;
    button.disabled = true;
    setStatus(form, 'busy', 'Sendingâ€¦');
    try {
      await rest('/rest/v1/rpc/submit_form', { method: 'POST', body: { p_slug: def.slug, p_answers: readAnswers(form, def.fields) } });
      const done = h('div', { class: 'form-card form-card--done', tabindex: '-1' },
        h('h2', { class: 'form-card__title' }, 'Thank you'),
        h('p', { class: 'prose' }, def.success_message || 'Your answers have been sent.'),
        h('a', { class: 'arrow-link', href: 'index.html' }, 'Back to the home page', icon('arrow')));
      form.replaceWith(done);
      done.focus();
    } catch (error) {
      setStatus(form, 'error', `Sorry, that did not go through: ${error.message}`);
      button.disabled = false;
    }
  });
  return form;
}

// A form section placed on a page in the website editor: <section data-form-embed="slug">.
// The membership form becomes a link to the registration page; a form that is gone or not yet published is left out.
async function loadFormSections() {
  const sections = [...document.querySelectorAll('[data-form-embed]')];
  if (!sections.length) return;
  const slugs = [...new Set(sections.map((section) => section.dataset.formEmbed).filter((slug) => /^[a-z0-9-]+$/.test(slug)))];
  const [rows, plans] = await Promise.all([
    slugs.length ? rest(`/rest/v1/forms?select=slug,title,description,fields,submit_label,success_message,status,kind&slug=in.(${slugs.join(',')})`) : [],
    activePlans().catch(() => []),
  ]);
  sections.forEach((section, i) => {
    const def = rows.find((row) => row.slug === section.dataset.formEmbed);
    const slot = section.querySelector('[data-form-slot]') || section;
    if (!def) { section.hidden = true; return; }
    if (def.kind === 'membership') {
      slot.replaceChildren(h('div', { class: 'form-card' },
        h('h2', { class: 'form-card__title' }, 'Register as a member'),
        h('p', { class: 'form-card__intro' }, 'Registration takes four short steps. After you register we will tell you how to pay your membership dues.'),
        h('a', { class: 'button button--green button--caps', href: 'join.html' }, 'Start registration')));
      return;
    }
    slot.replaceChildren(formCard(def, plans, `f${i + 1}`));
  });
}

// ---------------------------------------------------------------------------
// Gallery: years, then albums, then photos (gallery.html, and gallery.html?album=slug)
// ---------------------------------------------------------------------------

const albumHref = (slug) => `gallery.html?album=${encodeURIComponent(slug)}`;
const albumCover = (album) => album.cover_url || album.photos?.[0] || EVENT_PHOTOS[0];
const monthYearLong = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: LONDON });
const photoCount = (n) => `${n} photo${n === 1 ? '' : 's'}`;

function albumCard(album) {
  const href = albumHref(album.slug);
  return h('li', { class: 'album' },
    h('a', { class: 'album__media', href, tabindex: '-1', 'aria-hidden': 'true' },
      h('img', { src: albumCover(album), alt: '', loading: 'lazy' }),
      h('span', { class: 'album__count' }, icon('camera'), photoCount(album.photos?.length || 0))),
    h('div', { class: 'album__body' },
      h('p', { class: 'album__date' }, monthYearLong.format(new Date(album.album_date))),
      h('h3', { class: 'album__title' }, h('a', { href }, album.title))));
}

// A simple full-screen viewer: arrows and swipe move between photos, Escape closes.
function openViewer(photos, start, title) {
  let index = start;
  const image = h('img', { class: 'viewer__img', alt: '' });
  const counter = h('p', { class: 'viewer__count', 'aria-live': 'polite' });
  const dialog = h('dialog', { class: 'viewer', 'aria-label': `Photos: ${title}` },
    h('button', { class: 'viewer__close', type: 'button', 'aria-label': 'Close' }, 'Ã—'),
    h('button', { class: 'viewer__nav viewer__nav--prev', type: 'button', 'aria-label': 'Previous photo' }, icon('arrow')),
    image,
    h('button', { class: 'viewer__nav viewer__nav--next', type: 'button', 'aria-label': 'Next photo' }, icon('arrow')),
    counter);
  const show = (i) => {
    index = (i + photos.length) % photos.length;
    image.src = photos[index];
    counter.textContent = `${index + 1} of ${photos.length}`;
  };
  dialog.querySelector('.viewer__close').addEventListener('click', () => dialog.close());
  dialog.querySelector('.viewer__nav--prev').addEventListener('click', () => show(index - 1));
  dialog.querySelector('.viewer__nav--next').addEventListener('click', () => show(index + 1));
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(index - 1);
    if (event.key === 'ArrowRight') show(index + 1);
  });
  let touchX = null;
  dialog.addEventListener('touchstart', (event) => { touchX = event.touches[0].clientX; }, { passive: true });
  dialog.addEventListener('touchend', (event) => {
    if (touchX === null) return;
    const moved = event.changedTouches[0].clientX - touchX;
    if (Math.abs(moved) > 40) show(index + (moved < 0 ? 1 : -1));
    touchX = null;
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  show(start);
  dialog.showModal();
}

function photoGrid(photos, title) {
  return h('ul', { class: 'photo-grid' }, photos.map((url, i) => {
    const button = h('button', { class: 'photo-grid__item', type: 'button', 'aria-label': `Open photo ${i + 1} of ${photos.length}` }, h('img', { src: url, alt: '', loading: 'lazy' }));
    button.addEventListener('click', () => openViewer(photos, i, title));
    return h('li', {}, button);
  }));
}

async function loadGallery(container) {
  const slug = new URLSearchParams(location.search).get('album');
  if (slug) {
    const rows = await rest(`/rest/v1/albums?select=*,events(slug,title)&slug=eq.${encodeURIComponent(slug)}&limit=1`).catch(() => []);
    const album = rows[0];
    if (!album) {
      container.replaceChildren(h('h2', { class: 'heading' }, 'Album not found'), h('p', { class: 'prose' }, h('a', { href: 'gallery.html' }, 'See all albums'), '.'));
      return;
    }
    document.title = `${album.title} | Gallery | Nigerian Community Leeds`;
    setMeta('meta[property="og:image"]', 'content', albumCover(album));
    document.querySelector('main .banner__title')?.replaceChildren(album.title);
    document.querySelector('main .banner__image')?.setAttribute('src', albumCover(album));
    document.querySelector('main .crumbs')?.replaceChildren(
      h('li', {}, h('a', { href: 'index.html' }, 'Home')),
      h('li', {}, h('a', { href: 'gallery.html' }, 'Gallery')),
      h('li', { 'aria-current': 'page' }, album.title));
    container.replaceChildren(
      h('a', { class: 'arrow-link arrow-link--back', href: 'gallery.html' }, icon('arrow'), 'All albums'),
      h('header', { class: 'album-head' },
        h('div', {},
          h('p', { class: 'eyebrow' }, `${monthYearLong.format(new Date(album.album_date))} Â· ${photoCount(album.photos.length)}`),
          h('h2', { class: 'heading' }, album.title),
          album.description && h('p', { class: 'prose' }, album.description)),
        album.events && h('a', { class: 'happening__btn happening__btn--outline', href: eventHref(album.events.slug) }, 'About the event')),
      album.photos.length ? photoGrid(album.photos, album.title) : h('p', { class: 'prose' }, 'Photos for this album are on their way.'));
    return;
  }

  const albums = await rest('/rest/v1/albums?select=slug,title,album_date,cover_url,photos&order=album_date.desc').catch(() => []);
  if (!albums.length) {
    container.replaceChildren(h('p', { class: 'prose' }, 'Photo albums are on their way. In the meantime, see our ', h('a', { href: 'events.html' }, 'events'), '.'));
    return;
  }
  const years = new Map();
  albums.forEach((album) => {
    const year = album.album_date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(album);
  });
  const yearIds = [...years.keys()];
  container.replaceChildren(
    yearIds.length > 1 && h('nav', { class: 'year-tabs', 'aria-label': 'Years' }, yearIds.map((year) => h('a', { href: `#year-${year}` }, year))),
    ...yearIds.map((year) => h('section', { class: 'gallery-year', id: `year-${year}`, 'aria-labelledby': `year-${year}-title` },
      h('h2', { class: 'gallery-year__title', id: `year-${year}-title` }, year, h('span', {}, `${years.get(year).length} album${years.get(year).length === 1 ? '' : 's'}`)),
      h('ul', { class: 'albums' }, years.get(year).map(albumCard)))));
}

// Topic tiles on the welfare page choose the matching topic in the enquiry form.
document.querySelectorAll('a[data-topic]').forEach((tile) => {
  tile.addEventListener('click', () => {
    const select = document.querySelector('form[data-db-form="welfare"] select[name="topic"]');
    if (select && tile.getAttribute('href') === '#ask') select.value = tile.dataset.topic;
  });
});

function initForms() {
  document.querySelectorAll('form[data-db-form]').forEach((form) => {
    const handler = FORMS[form.dataset.dbForm];
    if (!handler) return;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (value(form, 'website')) return; // filled in only by spam robots
      if (!form.reportValidity()) return;
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      setStatus(form, 'busy', 'Sendingâ€¦');
      try {
        const message = await handler(form);
        form.reset();
        setStatus(form, 'ok', message);
      } catch (error) {
        setStatus(form, 'error', `Sorry, that did not go through: ${error.message} Please try again, or email admin@nigerialeeds.org.uk.`);
      } finally {
        button.disabled = false;
      }
    });
  });
}

// Membership dues and bank details on the membership page
async function loadDues(container) {
  const [plans, values] = await Promise.all([
    rest('/rest/v1/membership_plans?select=id,name,description,amount_pence,period_months&is_active=eq.true&order=sort_order'),
    settings(),
  ]);
  const money = (pence) => `Â£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;
  const priced = plans.filter((plan) => plan.amount_pence > 0);

  const select = document.querySelector('select[name="plan_id"]');
  if (select && plans.length) {
    select.replaceChildren(
      h('option', { value: '', selected: true, disabled: true }, 'Choose a membership type'),
      ...plans.map((plan) => h('option', { value: plan.id }, plan.amount_pence ? `${plan.name}, ${money(plan.amount_pence)} a year` : plan.name)));
  }

  if (priced.length) {
    container.querySelector('[data-dues-list]').replaceChildren(
      ...priced.map((plan) => h('li', {}, h('span', {}, plan.name), h('strong', {}, `${money(plan.amount_pence)} for ${plan.period_months} months`))));
    container.querySelector('[data-dues-list]').hidden = false;
    container.querySelector('[data-dues-pending]').hidden = true;
  }

  if (values.bank_account_number && values.bank_sort_code) {
    const bank = container.querySelector('[data-bank]');
    bank.querySelector('[data-bank-details]').replaceChildren(
      ...[
        ['Account name', values.bank_account_name],
        ['Bank', values.bank_name],
        ['Sort code', values.bank_sort_code],
        ['Account number', values.bank_account_number],
      ]
        .filter(([, text]) => text)
        .map(([label, text]) => h('div', {}, h('dt', {}, label), h('dd', {}, text))));
    bank.hidden = false;
  }
  if (values.card_payments_enabled === 'true') container.querySelector('[data-card-note]')?.removeAttribute('hidden');
}

// ---------------------------------------------------------------------------

const quietly = (promise) => promise.catch((error) => console.warn('NCL live content:', error.message));

document.querySelectorAll('[data-events-feed]').forEach((list) => quietly(loadEvents(list)));
if (document.body.dataset.page === 'events') quietly(loadEventPage());
document.querySelectorAll('[data-form-page]').forEach((container) => quietly(loadFormPage(container)));
quietly(loadFormSections());
document.querySelectorAll('[data-gallery]').forEach((container) => quietly(loadGallery(container)));
// Membership registration in steps (join.html).
document.querySelectorAll('[data-join]').forEach((card) => quietly(import('./ncl-join.js?v=3').then(({ startJoin }) => startJoin(card, { afterRegistration }))));
document.querySelectorAll('[data-news-feed]').forEach((list) => quietly(loadNews(list)));
document.querySelectorAll('[data-news-article]').forEach((container) => quietly(loadArticle(container)));
document.querySelectorAll('[data-dues]').forEach((container) => quietly(loadDues(container)));
// The events calendar (calendar.html).
document.querySelectorAll('[data-calendar]').forEach((root) => quietly(import('./ncl-calendar.js?v=12').then(({ startCalendar }) => startCalendar(root))));
quietly(loadSettings());
initForms();
