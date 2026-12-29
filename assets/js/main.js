const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Fallback captions; the page's own [data-slide-text] blocks (edited in the website editor) win.
const SLIDES = [
  {
    headline: ['One Community', 'In Leeds'],
    title: 'LACoN',
    meta: 'Football: since 2007',
    text: 'Teams and supporters at the Leeds African Cup of Nations, the one-day tournament that brings African communities and wider Leeds together.',
  },
  {
    headline: ['Culture Worth', 'Celebrating'],
    title: 'Gala Night',
    meta: 'Fundraising: every year',
    text: 'Guests at the annual gala awards night, which raises funds for the Nigeria House Leeds project.',
  },
  {
    headline: ['Learning Every', 'Saturday'],
    title: 'Excel@NCL',
    meta: 'School: term-time Saturdays',
    text: 'Pupils and parents from the supplementary school at Richmond Hill Community Centre, running since 2007.',
  },
];
const SLIDE_INTERVAL_MS = 10000;
const FADER_INTERVAL_MS = 5000;

function initHeader() {
  const header = document.querySelector('[data-header]');
  if (!header) return;

  const toTop = document.querySelector('[data-to-top]');
  const update = () => {
    header.classList.toggle('is-stuck', window.scrollY > 24);
    toTop?.classList.toggle('is-visible', window.scrollY > window.innerHeight);
  };
  update();
  window.addEventListener('scroll', update, { passive: true });
}

function initMenu() {
  const menu = document.querySelector('[data-menu]');
  const open = document.querySelector('[data-menu-open]');
  if (!menu || !open) return;

  open.addEventListener('click', () => menu.showModal());
  menu.addEventListener('click', (event) => {
    const clickedBackdrop = event.target === menu;
    if (clickedBackdrop || event.target.closest('a, [data-menu-close]')) menu.close();
  });
}

function initSlider() {
  const slider = document.querySelector('[data-slider]');
  if (!slider) return;

  const images = [...slider.querySelectorAll('[data-slide]')];
  const textBlocks = [...slider.querySelectorAll('[data-slide-text]')];
  const part = (block, name) => block.querySelector(`[data-part="${name}"]`)?.textContent.trim() ?? '';
  const slides = textBlocks.length
    ? textBlocks.map((block) => ({ headline: [part(block, 'line1'), part(block, 'line2')], title: part(block, 'title'), meta: part(block, 'meta'), text: part(block, 'text') }))
    : SLIDES;
  // One dot per slide, however many slides there are.
  const dotsWrap = slider.querySelector('.hero__dots');
  if (dotsWrap) {
    dotsWrap.replaceChildren(...images.map((_, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `hero__dot${i === 0 ? ' is-active' : ''}`;
      dot.dataset.dot = '';
      dot.setAttribute('aria-label', `Show slide ${i + 1}`);
      return dot;
    }));
  }
  const headline = slider.querySelector('[data-headline]');
  const title = slider.querySelector('[data-caption-title]');
  const meta = slider.querySelector('[data-caption-meta]');
  const text = slider.querySelector('[data-caption-text]');
  const content = slider.querySelector('.hero__content');
  const prevCount = slider.querySelector('[data-prev-count]');
  const nextCount = slider.querySelector('[data-next-count]');
  const dots = [...slider.querySelectorAll('[data-dot]')];
  const total = Math.min(images.length, slides.length);
  if (!total) return;
  let index = 0;
  let timer = null;

  const wrap = (i) => (i + total) % total;
  const label = (i) => `${String(wrap(i) + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`;

  const show = (next) => {
    index = wrap(next);
    const slide = slides[index];
    images.forEach((image, i) => image.classList.toggle('is-active', i === index));
    headline.replaceChildren(slide.headline[0], ...(slide.headline[1] ? [document.createElement('br'), slide.headline[1]] : []));
    title.textContent = slide.title;
    meta.textContent = slide.meta;
    text.textContent = slide.text;
    prevCount.textContent = label(index - 1);
    nextCount.textContent = label(index + 1);
    dots.forEach((dot, i) => dot.classList.toggle('is-active', i === index));
    // Restart the fade-in-bottom text animation for the new caption.
    if (content) {
      content.classList.remove('is-animating');
      void content.offsetWidth;
      content.classList.add('is-animating');
    }
  };

  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  const start = () => {
    if (reducedMotion.matches || timer) return;
    timer = setInterval(() => show(index + 1), SLIDE_INTERVAL_MS);
  };

  slider.querySelector('[data-prev]').addEventListener('click', () => { stop(); show(index - 1); });
  slider.querySelector('[data-next]').addEventListener('click', () => { stop(); show(index + 1); });
  dots.forEach((dot, i) => dot.addEventListener('click', () => { stop(); show(i); }));
  slider.addEventListener('pointerenter', stop);
  slider.addEventListener('pointerleave', start);
  slider.addEventListener('focusin', stop);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  show(0);
  start();
}

function initFader() {
  const fader = document.querySelector('[data-fader]');
  if (!fader) return;

  const items = [...fader.querySelectorAll('[data-fader-item]')];
  const dotsWrap = fader.querySelector('.dots');
  if (dotsWrap) {
    dotsWrap.replaceChildren(...items.map((_, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `dots__dot${i === 0 ? ' is-active' : ''}`;
      dot.dataset.faderDot = '';
      dot.setAttribute('aria-label', `Show photo ${i + 1}`);
      return dot;
    }));
  }
  const dots = [...fader.querySelectorAll('[data-fader-dot]')];
  if (items.length < 2) return;
  let index = 0;
  let timer = null;

  const show = (next) => {
    index = next % items.length;
    items.forEach((item, i) => item.classList.toggle('is-active', i === index));
    dots.forEach((dot, i) => {
      dot.classList.toggle('is-active', i === index);
      dot.setAttribute('aria-current', String(i === index));
    });
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  const start = () => {
    if (reducedMotion.matches || timer) return;
    timer = setInterval(() => show(index + 1), FADER_INTERVAL_MS);
  };

  dots.forEach((dot, i) => dot.addEventListener('click', () => { stop(); show(i); }));
  fader.addEventListener('pointerenter', stop);
  fader.addEventListener('pointerleave', start);
  start();
}

// The site has no server, so the contact form hands the message to the visitor's email app.
function initContactForm() {
  const form = document.querySelector('[data-contact-form]');
  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const subject = data.get('subject') || 'Message from the NCL website';
    const body = `${data.get('message')}\n\n${data.get('name')}`;
    const address = new URL(form.action).pathname;
    window.location.href = `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
}

// Membership registration has no server yet, so it also goes through the visitor's email app.
function initMailtoForm() {
  const form = document.querySelector('[data-mailto-form]');
  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const body = [...new FormData(form)]
      .filter(([, value]) => value)
      .map(([label, value]) => `${label}: ${value}`)
      .join('\n');
    const address = new URL(form.action).pathname;
    window.location.href = `mailto:${address}?subject=${encodeURIComponent(form.dataset.mailtoForm)}&body=${encodeURIComponent(body)}`;
  });
}

function initReveal() {
  const meter = document.querySelector('.meter');
  if (!meter) return;

  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      meter.classList.add('is-visible');
      observer.disconnect();
    },
    { threshold: 1 },
  );
  observer.observe(meter);
}

function initYear() {
  const year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());
}

// About page counters: rolling digits, triggered when the facts band scrolls into view.
function initCounters() {
  const facts = document.querySelector('.facts');
  const values = [...document.querySelectorAll('.facts__grid dd')];
  if (!facts || !values.length || reducedMotion.matches || !('IntersectionObserver' in window)) return;

  const build = (dd, text) => {
    const chars = [...text];
    const digits = new Map();
    for (let i = chars.length - 1, place = 0; i >= 0; i -= 1) {
      if (/\d/.test(chars[i])) {
        digits.set(i, { digit: Number(chars[i]), place });
        place += 1;
      }
    }
    const wrap = document.createElement('span');
    wrap.className = 'odo';
    wrap.setAttribute('aria-hidden', 'true');
    const strips = [];
    chars.forEach((ch, i) => {
      const info = digits.get(i);
      if (!info) {
        const sep = document.createElement('span');
        sep.className = 'odo-sep';
        sep.textContent = ch;
        wrap.append(sep);
        return;
      }
      const digit = document.createElement('span');
      digit.className = 'odo-digit';
      const strip = document.createElement('span');
      strip.className = 'odo-strip';
      const steps = 20 + info.digit;
      for (let s = 0; s <= steps; s += 1) {
        const slot = document.createElement('span');
        slot.textContent = String(s % 10);
        strip.append(slot);
      }
      digit.append(strip);
      wrap.append(digit);
      strips.push({ strip, steps, place: info.place });
    });
    dd.setAttribute('aria-label', text);
    dd.replaceChildren(wrap);
    return strips;
  };

  const runs = values.map((dd) => build(dd, dd.textContent.trim()));
  const play = () => {
    runs.forEach((strips) => strips.forEach(({ strip, steps, place }) => {
      strip.style.transitionDuration = `${(2.4 - place * 0.2).toFixed(2)}s`;
      strip.style.transitionDelay = `${(place * 0.06).toFixed(2)}s`;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        strip.style.transform = `translateY(-${steps * 1.1}em)`;
      }));
    }));
  };

  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    play();
  }, { threshold: 0.2, rootMargin: '0px 0px -6% 0px' });
  observer.observe(facts);
}

// About page trustees: clicking a card opens a popup with the full profile.
function initTrustees() {
  const triggers = [...document.querySelectorAll('[data-member-open]')];
  if (!triggers.length) return;

  const dialog = document.createElement('dialog');
  dialog.className = 'trustee-dialog';
  dialog.setAttribute('aria-labelledby', 'trustee-dialog-name');
  dialog.innerHTML = `
    <div class="trustee-dialog__panel">
      <button class="trustee-dialog__close" type="button" aria-label="Close trustee details">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
      <div class="trustee-dialog__media"><img class="trustee-dialog__img" alt=""></div>
      <div class="trustee-dialog__body">
        <p class="eyebrow">Board of Trustees</p>
        <h2 class="trustee-dialog__name" id="trustee-dialog-name"></h2>
        <p class="trustee-dialog__role"></p>
        <div class="trustee-dialog__bio"></div>
      </div>
    </div>`;
  document.body.append(dialog);

  const img = dialog.querySelector('.trustee-dialog__img');
  const nameEl = dialog.querySelector('.trustee-dialog__name');
  const roleEl = dialog.querySelector('.trustee-dialog__role');
  const bioEl = dialog.querySelector('.trustee-dialog__bio');
  const closeBtn = dialog.querySelector('.trustee-dialog__close');

  const open = (card) => {
    const photo = card.querySelector('.member__media img');
    const name = card.querySelector('.member__name')?.textContent.trim() ?? '';
    const role = card.querySelector('.member__role')?.textContent.trim() ?? '';
    const bio = card.querySelector('.member__bio');
    if (photo) {
      img.src = photo.currentSrc || photo.src;
      img.alt = `Portrait of ${name}`;
    }
    nameEl.textContent = name;
    roleEl.textContent = role;
    bioEl.replaceChildren();
    if (bio && bio.textContent.trim()) {
      [...bio.childNodes].forEach((node) => {
        if (node.nodeType === 1 || (node.nodeType === 3 && node.textContent.trim())) bioEl.append(node.cloneNode(true));
      });
    } else {
      const note = document.createElement('p');
      note.textContent = 'A full biography for this trustee is not available yet.';
      bioEl.append(note);
    }
    dialog.showModal();
  };

  triggers.forEach((btn) => btn.addEventListener('click', () => {
    const card = btn.closest('.member');
    if (card) open(card);
  }));
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}

initHeader();
initMenu();
initSlider();
initFader();
initContactForm();
initMailtoForm();
initReveal();
initCounters();
initTrustees();
initYear();
