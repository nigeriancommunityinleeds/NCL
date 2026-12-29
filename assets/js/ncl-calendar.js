// The events calendar (calendar.html): a month grid with month tabs, a year and
// category picker, selected-day event list, and a "List Schedule" sidebar.
// Events come from the same database table as the Events page, so anything added
// in Admin > Events shows here. Each event opens a details card with links to add
// it to Outlook, Google or any calendar app.
import { h, rest } from './ncl-core.js?v=2';
import { eventCover } from './ncl-covers.js?v=2';

const LONDON = 'Europe/London';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// One colour per kind of event, matching the event covers. Anything else gets the NCL green.
const COLOURS = {
  'Education': '#2f7d4f', 'Health': '#1b8a7a', "Members' meeting": '#5b6a62', 'Welfare': '#b5532f',
  "Women's Group": '#a43a6f', 'Fundraising': '#a6802a', 'Youth (NYCL)': '#1f6f94', 'Sport': '#008751',
  'Family': '#2b6fa3', 'Celebration': '#008751', 'Heritage': '#8a5a2b',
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
const shortDate = new Intl.DateTimeFormat('en-GB', { timeZone: LONDON, day: 'numeric', month: 'short', year: 'numeric' });

// Turn a database row into what the calendar needs.
function prepare(row) {
  const event = { ...row, colour: colourOf(row.category), cover: eventCover(row) };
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
  let activeCategory = 'all';
  let selectedDay = null;

  const categories = [...new Set(events.map((e) => e.category || 'Other'))].sort();
  const title = h('h2', { class: 'cal__title', id: 'cal-title' }, 'Events Calendar');
  const monthLabel = h('span', { class: 'cal__month-label', 'aria-live': 'polite' });
  const count = h('span', { class: 'cal__count', 'aria-live': 'polite' });
  const body = h('div', { class: 'cal__body' });
  const viewButtons = {
    month: h('button', { type: 'button', class: 'cal__seg', 'aria-pressed': 'false' }, svg('grid'), 'Month'),
    agenda: h('button', { type: 'button', class: 'cal__seg', 'aria-pressed': 'false' }, svg('list'), 'Agenda'),
  };
  const todayButton = h('button', { type: 'button', class: 'cal__btn' }, 'Today');
  const prevButton = h('button', { type: 'button', class: 'cal__icon-btn', 'aria-label': 'Previous month' }, svg('prev'));
  const nextButton = h('button', { type: 'button', class: 'cal__icon-btn', 'aria-label': 'Next month' }, svg('next'));
  const monthTabs = h('div', { class: 'cal__tabs', 'aria-label': 'Months' });

  const yearSelect = h('select', { class: 'cal__select cal__year', 'aria-label': 'Select year' });
  yearSelect.addEventListener('change', () => {
    year = Number(yearSelect.value);
    selectedDay = null;
    render();
  });
  const categorySelect = h('select', { class: 'cal__select cal__cat', 'aria-label': 'Filter by category' },
    h('option', { value: 'all' }, 'All categories'),
    categories.map((category) => h('option', { value: category }, category)));
  categorySelect.addEventListener('change', () => {
    activeCategory = categorySelect.value;
    selectedDay = null;
    render();
  });

  // The details card, like the peek card in Outlook.
  const dialog = h('dialog', { class: 'cal-peek', 'aria-labelledby': 'cal-peek-title' });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  document.body.append(dialog);

  function openEvent(event, opener) {
    const file = new Blob([icsFile(event)], { type: 'text/calendar' });
    const close = h('button', { type: 'button', class: `cal-peek__close${event.cover ? '' : ' cal-peek__close--plain'}`, 'aria-label': 'Close' }, svg('close'));
    close.addEventListener('click', () => dialog.close());
    const canAdd = Boolean(event.starts_at);
    dialog.replaceChildren(
      event.cover && h('img', { class: 'cal-peek__cover', src: event.cover, alt: event.image_url ? event.image_alt || '' : '' }),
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

  const chip = (event) => {
    const button = h('button', { type: 'button', class: `cal-chip${event.allDay ? ' cal-chip--allday' : ''}`, style: `--c:${event.colour}` },
      event.short && h('span', { class: 'cal-chip__time' }, event.short), h('span', { class: 'cal-chip__title' }, event.title));
    button.addEventListener('click', () => openEvent(event, button));
    return button;
  };

  const visible = () => events.filter((e) => activeCategory === 'all' || (e.category || 'Other') === activeCategory);
  const monthKey = () => `${year}-${String(month).padStart(2, '0')}`;
  const eventsOnDay = (shown, key) => shown.filter((e) => e.firstDay && e.firstDay <= key && e.lastDay >= key);

  function tbcBlock(list) {
    if (!list.length) return null;
    return h('div', { class: 'cal__tbc' },
      h('p', { class: 'cal__tbc-title' }, 'Date to be confirmed'),
      h('ul', {}, list.map((event) => h('li', {}, chip(event)))));
  }

  function dayPanelNodes() {
    const shown = visible();
    const label = selectedDay ? longDate.format(new Date(`${selectedDay}T12:00:00Z`)) : '';
    const dayEvents = selectedDay ? eventsOnDay(shown, selectedDay) : [];
    const head = h('div', { class: 'cal-daypanel__head' },
      h('div', {},
        h('p', { class: 'cal-daypanel__eyebrow' }, 'Events on'),
        h('h3', { class: 'cal-daypanel__title' }, selectedDay ? label : 'Pick a day')),
      dayEvents.length > 0 && h('span', { class: 'cal-daypanel__count' }, `${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}`));
    const nodes = [head];
    if (dayEvents.length) {
      nodes.push(h('ul', { class: 'cal-daypanel__list' }, dayEvents.map((event) => {
        const meta = [event.time, event.venue].filter(Boolean).join(' · ') || event.category || 'Event';
        const open = h('button', { type: 'button', class: 'cal-dayrow', style: `--c:${event.colour}` },
          h('span', { class: 'cal-dayrow__top' },
            h('span', { class: 'cal-dayrow__tag' }, event.category || 'Event'),
            h('span', { class: 'cal-dayrow__time' }, meta),
            h('span', { class: 'cal-dayrow__go', 'aria-hidden': 'true' }, svg('arrow'))),
          h('span', { class: 'cal-dayrow__title' }, event.title),
          event.summary && h('span', { class: 'cal-dayrow__text' }, event.summary));
        open.addEventListener('click', () => openEvent(event, open));
        return h('li', {}, open);
      })));
    } else {
      nodes.push(h('p', { class: 'cal-daypanel__empty' }, selectedDay ? 'No events on this day. Pick a day with a coloured dot, or switch to Agenda.' : 'Pick a day with a coloured dot to see its events.'));
    }
    return nodes;
  }

  function selectDay(key) {
    selectedDay = key;
    root.querySelectorAll('.cal-day[data-day]').forEach((td) => {
      const on = td.dataset.day === key;
      td.classList.toggle('is-selected', on);
      td.querySelector('.cal-day__num')?.setAttribute('aria-pressed', String(on));
    });
    const panel = root.querySelector('.cal-daypanel');
    if (panel) panel.replaceChildren(...dayPanelNodes());
  }

  function defaultSelection(mk) {
    const shown = visible();
    const has = (key) => eventsOnDay(shown, key).length > 0;
    if (selectedDay && selectedDay.startsWith(mk) && has(selectedDay)) return selectedDay;
    if (today.startsWith(mk) && has(today)) return today;
    for (let d = 1; d <= daysIn(year, month); d += 1) {
      const key = dayKey(year, month, d);
      if (has(key)) return key;
    }
    return selectedDay && selectedDay.startsWith(mk) ? selectedDay : null;
  }

  function renderMonth() {
    const mk = monthKey();
    const shown = visible();
    selectedDay = defaultSelection(mk);
    const first = weekdayIndex(year, month, 1);
    const total = daysIn(year, month);
    const startKey = addDays(dayKey(year, month, 1), -first);
    const weeks = Math.ceil((first + total) / 7);
    const table = h('table', { class: 'cal-grid', 'aria-labelledby': 'cal-title' },
      h('thead', {}, h('tr', {}, WEEKDAYS.map((day) => h('th', { scope: 'col', abbr: day }, h('span', { class: 'cal-grid__long' }, day.slice(0, 3)), h('span', { class: 'cal-grid__short', 'aria-hidden': 'true' }, day[0]))))),
      h('tbody', {}, Array.from({ length: weeks }, (_, w) => h('tr', {}, Array.from({ length: 7 }, (__, d) => {
        const key = addDays(startKey, w * 7 + d);
        const inMonth = key.startsWith(mk);
        const dayEvents = eventsOnDay(shown, key);
        const [, , dd] = key.split('-').map(Number);
        const label = longDate.format(new Date(`${key}T12:00:00Z`));
        const selected = key === selectedDay;
        const num = h('button', {
          type: 'button',
          class: 'cal-day__num',
          'aria-pressed': String(selected),
          'aria-label': `${label}${dayEvents.length ? `, ${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}` : ', no events'}`,
        }, dd);
        num.addEventListener('click', () => selectDay(key));
        const events = dayEvents.length > 0 ? h('div', { class: 'cal-day__events' },
          dayEvents.slice(0, 2).map((event) => {
            const bar = h('button', { type: 'button', class: 'cal-bar', style: `--c:${event.colour}` },
              event.short && h('span', { class: 'cal-bar__time' }, event.short),
              h('span', { class: 'cal-bar__title' }, event.title));
            bar.addEventListener('click', (ev) => { ev.stopPropagation(); openEvent(event, bar); });
            return bar;
          }),
          dayEvents.length > 2 && h('span', { class: 'cal-day__more' }, `+${dayEvents.length - 2} more`),
          h('span', { class: 'cal-day__dots', 'aria-hidden': 'true' }, dayEvents.slice(0, 4).map((event) => h('i', { style: `--c:${event.colour}` })))) : null;
        const td = h('td', { class: `cal-day${inMonth ? '' : ' cal-day--out'}${key === today ? ' cal-day--today' : ''}${dayEvents.length ? ' cal-day--busy' : ''}${selected ? ' is-selected' : ''}`, 'data-day': key }, num, events);
        td.addEventListener('click', (ev) => { if (!ev.target.closest('button')) selectDay(key); });
        return td;
      })))));
    return [
      tbcBlock(shown.filter((e) => e.tbcMonth === mk)),
      h('div', { class: 'cal-grid__wrap' }, table),
      h('section', { class: 'cal-daypanel', 'aria-live': 'polite' }, ...dayPanelNodes()),
    ];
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
        h('span', { class: 'cal-agenda__cat', style: `--c:${event.colour}` }, event.category || 'Event'),
        h('span', { class: 'cal-agenda__title' }, event.title),
        event.summary && h('span', { class: 'cal-agenda__text' }, event.summary),
        h('span', { class: 'cal-agenda__meta' }, [event.time, event.venue].filter(Boolean).join(' · ') || event.category));
      open.addEventListener('click', () => openEvent(event, open));
      return h('li', { class: `cal-agenda__row${key === today ? ' cal-agenda__row--today' : ''}`, style: `--c:${event.colour}` },
        h('span', { class: 'cal-agenda__date', 'aria-hidden': !date ? 'false' : 'true' },
          date ? [h('span', { class: 'cal-agenda__dow' }, WEEKDAYS[(date.getUTCDay() + 6) % 7].slice(0, 3)), h('span', { class: 'cal-agenda__dom' }, date.getUTCDate()), h('span', { class: 'cal-agenda__mon' }, MONTHS[date.getUTCMonth()].slice(0, 3))] : h('span', { class: 'cal-agenda__tbc' }, 'TBC')),
        h('span', { class: 'visually-hidden' }, key ? longDate.format(date) : event.when),
        open);
    }
  }

  function updateNavControls() {
    const years = new Set([todayY, year, todayY + 1]);
    events.forEach((event) => {
      if (event.firstDay && event.lastDay >= today) years.add(Number(event.firstDay.slice(0, 4)));
      if (event.tbcMonth) years.add(Number(event.tbcMonth.slice(0, 4)));
    });
    yearSelect.replaceChildren(...[...years].sort((a, b) => a - b).map((y) => h('option', { value: String(y) }, String(y))));
    yearSelect.value = String(year);
    const tabs = [-1, 0, 1].map((offset) => {
      let m = month + offset;
      let y = year;
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      const tab = h('button', {
        type: 'button',
        class: `cal__tab${offset === 0 ? ' is-active' : ''}`,
        ...(offset === 0 ? { 'aria-current': 'date' } : {}),
      }, `${MONTHS[m - 1]} ${y}`);
      tab.addEventListener('click', () => { year = y; month = m; selectedDay = null; render(); });
      return tab;
    });
    monthTabs.replaceChildren(...tabs);
  }

  function render({ animate = true } = {}) {
    monthLabel.textContent = view === 'month' ? `${MONTHS[month - 1]} ${year}` : `From ${MONTHS[month - 1]} ${year}`;
    const mk = monthKey();
    const firstKey = `${mk}-01`;
    const lastKey = `${mk}-${String(daysIn(year, month)).padStart(2, '0')}`;
    const shown = visible();
    const monthTotal = shown.filter((event) => (event.firstDay && event.firstDay <= lastKey && event.lastDay >= firstKey) || event.tbcMonth === mk).length;
    const comingUp = shown.filter((event) => (event.firstDay && event.lastDay >= firstKey) || (event.tbcMonth && event.tbcMonth >= mk)).length;
    count.textContent = view === 'month'
      ? `${monthTotal} ${monthTotal === 1 ? 'event' : 'events'}`
      : `${comingUp} coming up`;
    for (const [name, button] of Object.entries(viewButtons)) button.setAttribute('aria-pressed', String(view === name));
    root.dataset.view = view;
    body.replaceChildren(...(view === 'month' ? renderMonth() : renderAgenda()).filter(Boolean));
    if (animate) {
      body.classList.remove('cal__body--in');
      void body.offsetWidth;
      body.classList.add('cal__body--in');
    }
    updateNavControls();
    const query = new URLSearchParams(location.search);
    query.set('m', mk);
    query.set('view', view);
    history.replaceState(null, '', `${location.pathname}?${query}${location.hash}`);
  }

  const move = (step) => { month += step; if (month < 1) { month = 12; year -= 1; } if (month > 12) { month = 1; year += 1; } selectedDay = null; render(); };
  prevButton.addEventListener('click', () => move(-1));
  nextButton.addEventListener('click', () => move(1));
  todayButton.addEventListener('click', () => { year = todayY; month = todayM; selectedDay = today; render(); });
  viewButtons.month.addEventListener('click', () => { view = 'month'; selectedDay = null; render(); });
  viewButtons.agenda.addEventListener('click', () => { view = 'agenda'; render(); });
  root.addEventListener('keydown', (event) => {
    if (event.target.closest('input, select, dialog')) return;
    if (event.key === 'PageUp') { event.preventDefault(); move(-1); }
    if (event.key === 'PageDown') { event.preventDefault(); move(1); }
  });

  const upcoming = events.filter((e) => e.firstDay && e.lastDay >= today).slice(0, 6);
  const schedule = h('ul', { class: 'cal-schedule' }, upcoming.map((event) => {
    const item = h('button', { type: 'button', class: 'cal-schedule__item', style: `--c:${event.colour}` },
      h('span', { class: 'cal-schedule__head' },
        h('span', { class: 'cal-schedule__title' }, event.title),
        h('span', { class: 'cal-schedule__date' }, event.firstDay ? shortDate.format(new Date(`${event.firstDay}T12:00:00Z`)) : event.when)),
      h('span', { class: 'cal-schedule__meta' },
        event.venue && h('span', { class: 'cal-schedule__meta-item' }, svg('pin'), event.venue),
        event.time && h('span', { class: 'cal-schedule__meta-item' }, svg('clock'), event.time)),
      event.summary && h('span', { class: 'cal-schedule__text' }, event.summary));
    item.addEventListener('click', () => openEvent(event, item));
    return h('li', {}, item);
  }));

  root.replaceChildren(
    h('div', { class: 'cal__bar' },
      h('div', { class: 'cal__top' },
        h('div', { class: 'cal__heading' },
          title,
          h('p', { class: 'cal__sub' }, monthLabel, h('span', { class: 'cal__sub-dot', 'aria-hidden': 'true' }, '·'), count)),
        h('div', { class: 'cal__tools' },
          h('label', { class: 'cal__pick' }, h('span', { class: 'cal__pick-label' }, 'Select Year'), yearSelect),
          h('label', { class: 'cal__pick' }, h('span', { class: 'cal__pick-label' }, 'Category'), categorySelect),
          todayButton,
          h('div', { class: 'cal__views', role: 'group', 'aria-label': 'Calendar view' }, viewButtons.month, viewButtons.agenda))),
      h('div', { class: 'cal__tabrow' }, prevButton, nextButton, monthTabs)),
    h('div', { class: 'cal__layout' },
      h('div', { class: 'cal__main' }, body),
      h('aside', { class: 'cal__side', 'aria-label': 'Calendar schedule' },
        upcoming.length > 0 && h('div', { class: 'cal__panel' }, h('h3', { class: 'cal__panel-title cal__panel-title--plain' }, 'List Schedule'), schedule))));
  render();
}
