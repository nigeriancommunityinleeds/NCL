// Light/dark switch for the redesign. Light is the default; a visitor's choice is
// remembered in localStorage and applied before first paint by the snippet in the layout's <head>.
const STORAGE_KEY = 'ncl-theme';

function initThemeToggle() {
  const toggle = document.querySelector('[data-theme-toggle]');
  if (!toggle) return;

  const root = document.documentElement;
  const sync = () => toggle.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
  sync();

  toggle.addEventListener('click', () => {
    const dark = root.dataset.theme !== 'dark';
    if (dark) root.dataset.theme = 'dark';
    else delete root.dataset.theme;
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Private browsing can block storage; the switch still works for this visit.
    }
    sync();
  });
}

initThemeToggle();

// Scroll reveal: sections rise in once as they come into view. Only runs when the
// visitor has not asked for reduced motion; without this script everything just shows.
function initReveal() {
  const motionOk = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!motionOk || !('IntersectionObserver' in window)) return;

  const main = document.querySelector('main') || document.body;
  const pick = (selector, kind) => {
    main.querySelectorAll(selector).forEach((el) => {
      if (el.closest('.hero') || el.hasAttribute('data-reveal')) return;
      el.setAttribute('data-reveal', kind || '');
    });
  };

  // Photos open like a curtain; everything else rises.
  pick('.working__image, .voice__portrait', 'photo');
  pick([
    '.mission .eyebrow', '.mission .heading', '.mission .prose', '.mission__actions', '.fader',
    '.working__copy > *', '.causes__head', '.section-head', '.cause',
    '.voice__copy', '.voice__quote', '.press__inner', '.services__copy', '.tile',
    '.gallery__grid li', '.events__head', '.happening', '.join',
  ].join(','));

  // Cards in a row come in one after another.
  ['.cause', '.tile', '.gallery__grid li', '.happening'].forEach((selector) => {
    main.querySelectorAll(selector).forEach((el) => {
      const index = Array.prototype.indexOf.call(el.parentElement.children, el);
      el.style.setProperty('--delay', `${Math.min(index, 5) * 90}ms`);
    });
  });

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });

  main.querySelectorAll('[data-reveal]').forEach((el) => observer.observe(el));
  document.documentElement.classList.add('reveal-ready');
}

initReveal();
