// The events calendar (calendar.html), laid out like the Outlook and Teams calendars:
// a month grid with Today and previous/next, an agenda list (the default on phones), category filters,
// and a details card for each event with links to add it to Outlook, Google or any calendar app.
// Events come from the same database table as the Events page, so anything added in Admin > Events shows here.
import { h, rest } from './ncl-core.js';

const LONDON = 'Europe/London';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// One colour per kind of event, matching the event covers. Anything else gets the NCL green.
const COLOURS = {
  "Education": '#2f7d4f', "Health": '#1b8a7a', "Members' meeting": '#5b6a62', "Welfare": '#b5532f',
  "Women's Group": '#a43a6f', "Fundraising": '#a6802a', "Youth (NYCL)": '#1f6f94', "Sport": '#008751',
  "Family": '#2b6fa3', "Celebration": '#008751', "Heritage": '#8a5a2b',
};
const colourOf = (category) => COLOURS[category] || '#008751';

const ICONS = {
  prev: '<path d="m15 6-6 6 6 6"/>', next: '<path d="m9 6 6 6-6 6"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
  grid: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M9 9v12M15 9v12M3 15h18"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  download: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
};
const svg = (name) => h('span', { class: 'icon-wrap', html: `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>` });

// Dates are worked out in UK time, whatever the visitor's own time zone.
const partsFmt = new Intl.DateTimeFormat('en-GB', { timeZone: LONDON, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function londonParts(date) {
  const p = Object.fromEntries(partsFmt.formatToParts(date).map(({ type, value }) => [type, value]));
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute };
}
const dayKey = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const keyOf = (date) => { const p = londonParts(date); return dayKey(p.y, p.m, p.d); };
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const weekdayIndex = (y, m, d) => (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Monday = 0
const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return dayKey(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };

function timeText(date) {
  const { hh, mm } = londonParts(date);
  const hour = hh % 12 || 12;
  return `${hour}${mm ? `:${String(mm).padStart(2, '0')}` : ''}${hh < 12 ? 'am' : 'pm'}`;
}
const longDate = new Intl.DateTimeFormat('en-GB', { timeZone: LONDON, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Turn a database row into what the calendar needs.
function prepare(row) {
  const event = { ...row, colour: colourOf(row.category) };
  if (row.starts_at) {
    const start = new Date(row.starts_at);
    const end = row.ends_at ? new Date(row.ends_at) : null;
    const startParts = londonParts(start);
    // Midnight with no clock time given means the whole day (or days).
    event.allDay = !/\d/.test(row.time_label || '') && startParts.hh === 0 && startParts.mm === 0;
    event.firstDay = keyOf(start);
    event.lastDay = end ? keyOf(end) : event.firstDay;
    event.when = event.firstDay === event.lastDay
      ? longDate.format(start)
      : `${longDate.format(start)} to ${longDate.format(end)}`;
    event.time = event.allDay ? (row.time_label || 'All day') : (row.time_label || `${timeText(start)}${end ? ` to ${timeText(end)}` : ''}`);
    event.short = event.allDay ? '' : timeText(start);
  } else {
    // "March 2027, date to be confirmed": shown under that month.
    const match = (row.date_label || '').match(new RegExp(`(${MONTHS.join('|')})\\s+(\\d{4})`));
    if (!match) return null;
    event.tbcMonth = `${match[2]}-${String(MONTHS.indexOf(match[1]) + 1).padStart(2, '0')}`;
    event.when = row.date_label;
    event.time = row.time_label || '';
  }
  return event;
}

// Calendar files and links ---------------------------------------------------------------------
const icsStamp = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsDate = (key) => key.replace(/-/g, '');
const icsText = (text) => String(text || '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
const eventUrl = (event) => new URL(`events.html?event=${encodeURIComponent(event.slug)}`, location.href).href;

function timesFor(event) {
  const start = new Date(event.starts_at);
  const end = event.ends_at ? new Date(event.ends_at) : new Date(start.getTime() + 2 * 3600e3);
  return { start, end };
}

function icsFile(event) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nigerian Community Leeds//Events//EN', 'BEGIN:VEVENT',
    `UID:${event.slug}@nigerialeeds.org.uk`, `DTSTAMP:${icsStamp(new Date())}`];
  if (event.allDay) lines.push(`DTSTART;VALUE=DATE:${icsDate(event.firstDay)}`, `DTEND;VALUE=DATE:${icsDate(addDays(event.lastDay, 1))}`);
  else { const { start, end } = timesFor(event); lines.push(`DTSTART:${icsStamp(start)}`, `DTEND:${icsStamp(end)}`); }
  lines.push(`SUMMARY:${icsText(event.title)}`, `DESCRIPTION:${icsText(`${event.summary || ''}\n${eventUrl(event)}`)}`);
  if (event.venue) lines.push(`LOCATION:${icsText(event.venue)}`);
  lines.push(`URL:${eventUrl(event)}`, 'END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

function outlookLink(event) {
  const params = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: event.title, body: `${event.summary || ''}\n\n${eventUrl(event)}`, location: event.venue || '' });
  if (event.allDay) { params.set('startdt', event.firstDay); params.set('enddt', addDays(event.lastDay, 1)); params.set('allday', 'true'); }
  else { const { start, end } = timesFor(event); params.set('startdt', start.toISOString()); params.set('enddt', end.toISOString()); }
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params}`;
}

function googleLink(event) {
  const dates = event.allDay
    ? `${icsDate(event.firstDay)}/${icsDate(addDays(event.lastDay, 1))}`
    : (({ start, end }) => `${icsStamp(start)}/${icsStamp(end)}`)(timesFor(event));
  const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates, details: `${event.summary || ''}\n\n${eventUrl(event)}`, location: event.venue || '' });
  return `https://calendar.google.com/calendar/render?${params}`;
}

// ---------------------------------------------------------------------------------------------

export async function startCalendar(root) {
  const rows = await rest('/rest/v1/events?select=slug,title,category,starts_at,ends_at,date_label,time_label,venue,summary,image_url,image_alt,is_ongoing&is_ongoing=eq.false&order=starts_at.asc.nullslast&limit=400');
  const events = rows.map(prepare).filter(Boolean);

  const today = keyOf(new Date());
  const [todayY, todayM] = today.split('-').map(Number);
  const params = new URLSearchParams(location.search);
  const narrow = window.matchMedia('(max-width: 47.99rem)');

  // Open on the month asked for, else this month if it has events, else the month of the next event.
  let year = todayY;
  let month = todayM;
  const asked = params.get('m')?.match(/^(\d{4})-(\d{2})$/);
  if (asked) { year = +asked[1]; month = +asked[2]; }
  else {
    const thisMonth = `${todayY}-${String(todayM).padStart(2, '0')}`;
    const hasThisMonth = events.some((e) => (e.firstDay && e.firstDay.startsWith(thisMonth)) || e.tbcMonth === thisMonth);
    const next = events.find((e) => e.firstDay && e.lastDay >= today);
    if (!hasThisMonth && next) [year, month] = next.firstDay.split('-').map(Number);
  }
  let view = params.get('view') === 'agenda' || (!params.get('view') && narrow.matches) ? 'agenda' : 'month';
  const hidden = new Set();

  const categories = [...new Set(events.map((e) => e.category || 'Other'))].sort();
  const title = h('h2', { class: 'cal__title', id: 'cal-title', 'aria-live': 'polite' });
  const body = h('div', { class: 'cal__body' });
  const viewButtons = {
    month: h('button', { type: 'button', class: 'cal__seg', 'aria-pressed': 'false' }, svg('grid'), 'Month'),
    agenda: h('button', { type: 'button', class: 'cal__seg', 'aria-pressed': 'false' }, svg('list'), 'Agenda'),
  };
  const todayButton = h('button', { type: 'button', class: 'cal__btn' }, 'Today');
  const prevButton = h('button', { type: 'button', class: 'cal__icon-btn', 'aria-label': 'Previous month' }, svg('prev'));
  const nextButton = h('button', { type: 'button', class: 'cal__icon-btn', 'aria-label': 'Next month' }, svg('next'));

  const legend = h('ul', { class: 'cal__legend' }, categories.map((category) => {
    const box = h('input', { type: 'checkbox', checked: true });
    box.addEventListener('change', () => { if (box.checked) hidden.delete(category); else hidden.add(category); render(); });
    return h('li', {}, h('label', { class: 'cal__filter', style: `--c:${colourOf(category)}` }, box, h('span', { class: 'cal__dot', 'aria-hidden': 'true' }), category));
  }));

  // The details card, like the peek card in Outlook.
  const dialog = h('dialog', { class: 'cal-peek', 'aria-labelledby': 'cal-peek-title' });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  document.body.append(dialog);

  function openEvent(event, opener) {
    const file = new Blob([icsFile(event)], { type: 'text/calendar' });
    const close = h('button', { type: 'button', class: 'cal-peek__close', 'aria-label': 'Close' }, svg('close'));
    close.addEventListener('click', () => dialog.close());
    const canAdd = Boolean(event.starts_at);
    dialog.replaceChildren(
      event.image_url && h('img', { class: 'cal-peek__cover', src: event.image_url, alt: event.image_alt || '' }),
      close,
      h('div', { class: 'cal-peek__body', style: `--c:${event.colour}` },
        h('p', { class: 'cal-peek__cat' }, h('span', { class: 'cal__dot', 'aria-hidden': 'true' }), event.category || 'Event'),
        h('h3', { class: 'cal-peek__title', id: 'cal-peek-title' }, event.title),
        h('ul', { class: 'cal-peek__facts' },
          h('li', {}, svg('calendar'), event.when),
          event.time && h('li', {}, svg('clock'), event.time),
          event.venue && h('li', {}, svg('pin'), event.venue)),
        event.summary && h('p', { class: 'cal-peek__summary' }, event.summary),
        h('div', { class: 'cal-peek__actions' },
          h('a', { class: 'button button--green', href: `events.html?event=${encodeURIComponent(event.slug)}` }, 'View event'),
          canAdd && h('details', { class: 'cal-peek__add' },
            h('summary', { class: 'cal-peek__addbtn' }, svg('calendar'), 'Add to calendar'),
            h('ul', {},
              h('li', {}, h('a', { href: outlookLink(event), target: '_blank', rel: 'noopener noreferrer' }, 'Outlook')),
              h('li', {}, h('a', { href: googleLink(event), target: '_blank', rel: 'noopener noreferrer' }, 'Google Calendar')),
              h('li', {}, h('a', { href: URL.createObjectURL(file), download: `${event.slug}.ics` }, svg('download'), 'Apple, Teams or other (.ics file)')))))));
    dialog.onclose = () => opener?.focus();
    dialog.showModal();
  }

  const chip = (event, { continued = false } = {}) => {
    const button = h('button', { type: 'button', class: `cal-chip${event.allDay ? ' cal-chip--allday' : ''}${continued ? ' cal-chip--cont' : ''}`, style: `--c:${event.colour}` },
      event.short && h('span', { class: 'cal-chip__time' }, event.short), h('span', { class: 'cal-chip__title' }, event.title));
    button.addEventListener('click', () => openEvent(event, button));
    return button;
  };

  const visible = () => events.filter((e) => !hidden.has(e.category || 'Other'));
  const monthKey = () => `${year}-${String(month).padStart(2, '0')}`;

  function tbcBlock(list) {
    if (!list.length) return null;
    return h('div', { class: 'cal__tbc' },
      h('p', { class: 'cal__tbc-title' }, 'Date to be confirmed'),
      h('ul', {}, list.map((event) => h('li', {}, chip(event)))));
  }

  function renderMonth() {
    const mk = monthKey();
    const shown = visible();
    const first = weekdayIndex(year, month, 1);
    const total = daysIn(year, month);
    const startKey = addDays(dayKey(year, month, 1), -first);
    const weeks = Math.ceil((first + total) / 7);
    const table = h('table', { class: 'cal-grid', 'aria-labelledby': 'cal-title' },
      h('thead', {}, h('tr', {}, WEEKDAYS.map((day) => h('th', { scope: 'col', abbr: day }, h('span', { class: 'cal-grid__long' }, day.slice(0, 3)), h('span', { class: 'cal-grid__short', 'aria-hidden': 'true' }, day[0]))))),
      h('tbody', {}, Array.from({ length: weeks }, (_, w) => h('tr', {}, Array.from({ length: 7 }, (__, d) => {
        const key = addDays(startKey, w * 7 + d);
        const inMonth = key.startsWith(mk);
        const dayEvents = shown.filter((e) => e.firstDay && e.firstDay <= key && e.lastDay >= key);
        const [, , dd] = key.split('-').map(Number);
        const label = longDate.format(new Date(`${key}T12:00:00Z`));
        return h('td', { class: `cal-day${inMonth ? '' : ' cal-day--out'}${key === today ? ' cal-day--today' : ''}${dayEvents.length ? ' cal-day--busy' : ''}` },
          h('span', { class: 'cal-day__num' }, h('span', { class: 'visually-hidden' }, label), h('span', { 'aria-hidden': 'true' }, dd)),
          dayEvents.length > 0 && h('ul', { class: 'cal-day__events' }, dayEvents.map((e) => h('li', {}, chip(e, { continued: e.firstDay < key && d !== 0 })))));
      })))));
    return [tbcBlock(shown.filter((e) => e.tbcMonth === mk)), h('div', { class: 'cal-grid__wrap' }, table)];
  }

  function renderAgenda() {
    const mk = monthKey();
    const shown = visible();
    const groups = [];
    // The chosen month and the eleven after it, so the whole programme can be scrolled through.
    for (let i = 0; i < 12; i++) {
      const y = year + Math.floor((month - 1 + i) / 12);
      const m = ((month - 1 + i) % 12) + 1;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const dated = shown.filter((e) => e.firstDay && (e.firstDay.startsWith(key) || (e.firstDay < `${key}-01` && e.lastDay >= `${key}-01`)));
      const tbc = shown.filter((e) => e.tbcMonth === key);
      if (!dated.length && !tbc.length) continue;
      groups.push(h('section', { class: 'cal-agenda__month', 'aria-label': `${MONTHS[m - 1]} ${y}` },
        h('h3', { class: 'cal-agenda__head' }, `${MONTHS[m - 1]} ${y}`),
        h('ul', { class: 'cal-agenda__list' },
          tbc.map((event) => agendaRow(event, null)),
          dated.map((event) => agendaRow(event, event.firstDay < `${key}-01` ? `${key}-01` : event.firstDay)))));
    }
    if (!groups.length) return [h('p', { class: 'cal__empty' }, `Nothing in the calendar from ${MONTHS[month - 1]} ${year} onwards yet.`)];
    return groups;
    function agendaRow(event, key) {
      const date = key ? new Date(`${key}T12:00:00Z`) : null;
      const open = h('button', { type: 'button', class: 'cal-agenda__open' },
        h('span', { class: 'cal-agenda__title' }, event.title),
        h('span', { class: 'cal-agenda__meta' }, [event.time, event.venue].filter(Boolean).join(' · ') || event.category));
      open.addEventListener('click', () => openEvent(event, open));
      return h('li', { class: `cal-agenda__row${key === today ? ' cal-agenda__row--today' : ''}`, style: `--c:${event.colour}` },
        h('span', { class: 'cal-agenda__date', 'aria-hidden': !date ? 'false' : 'true' },
          date ? [h('span', { class: 'cal-agenda__dow' }, WEEKDAYS[(date.getUTCDay() + 6) % 7].slice(0, 3)), h('span', { class: 'cal-agenda__dom' }, date.getUTCDate())] : h('span', { class: 'cal-agenda__tbc' }, 'TBC')),
        h('span', { class: 'cal-agenda__bar', 'aria-hidden': 'true' }),
        h('span', { class: 'visually-hidden' }, key ? longDate.format(date) : event.when),
        open);
    }
  }

  function render() {
    title.textContent = view === 'month' ? `${MONTHS[month - 1]} ${year}` : `From ${MONTHS[month - 1]} ${year}`;
    for (const [name, button] of Object.entries(viewButtons)) button.setAttribute('aria-pressed', String(view === name));
    root.dataset.view = view;
    body.replaceChildren(...(view === 'month' ? renderMonth() : renderAgenda()).filter(Boolean));
    const query = new URLSearchParams(location.search);
    query.set('m', monthKey());
    query.set('view', view);
    history.replaceState(null, '', `${location.pathname}?${query}${location.hash}`);
  }

  const move = (step) => { month += step; if (month < 1) { month = 12; year -= 1; } if (month > 12) { month = 1; year += 1; } render(); };
  prevButton.addEventListener('click', () => move(-1));
  nextButton.addEventListener('click', () => move(1));
  todayButton.addEventListener('click', () => { year = todayY; month = todayM; render(); });
  viewButtons.month.addEventListener('click', () => { view = 'month'; render(); });
  viewButtons.agenda.addEventListener('click', () => { view = 'agenda'; render(); });
  root.addEventListener('keydown', (event) => {
    if (event.target.closest('input, dialog')) return;
    if (event.key === 'PageUp') { event.preventDefault(); move(-1); }
    if (event.key === 'PageDown') { event.preventDefault(); move(1); }
  });

  const upcoming = events.filter((e) => e.firstDay && e.lastDay >= today).slice(0, 4);
  const upNext = h('ul', { class: 'cal-next' }, upcoming.map((event) => {
    const open = h('button', { type: 'button', class: 'cal-next__open', style: `--c:${event.colour}` },
      h('span', { class: 'cal-next__title' }, event.title), h('span', { class: 'cal-next__when' }, `${event.when}${event.short ? `, ${event.short}` : ''}`));
    open.addEventListener('click', () => openEvent(event, open));
    return h('li', {}, open);
  }));

  root.replaceChildren(
    h('div', { class: 'cal__bar' },
      h('div', { class: 'cal__nav' }, todayButton, prevButton, nextButton, title),
      h('div', { class: 'cal__views', role: 'group', 'aria-label': 'Calendar view' }, viewButtons.month, viewButtons.agenda)),
    h('div', { class: 'cal__layout' },
      h('div', { class: 'cal__main' }, body),
      h('aside', { class: 'cal__side', 'aria-label': 'Calendar options' },
        upcoming.length > 0 && h('div', { class: 'cal__panel' }, h('h3', { class: 'cal__panel-title' }, 'Up next'), upNext),
        h('div', { class: 'cal__panel' }, h('h3', { class: 'cal__panel-title' }, 'Show'), legend),
        h('p', { class: 'cal__hint' }, 'Select an event to see the details and add it to your own calendar.'))));
  render();
}
