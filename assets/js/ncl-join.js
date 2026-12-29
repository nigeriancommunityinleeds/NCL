// Membership registration in four steps (join.html): About you, Background, Address, Confirm.
// The questions come from the membership form in the admin form builder, so staff can reword them or add
// their own (extra questions go in the Background step, tick boxes in Confirm). Until those load, the
// built-in copy in ncl-member-form.js is shown. Answers are sent once, from the last step, with submit_form.
import { h, rest } from './ncl-core.js?v=2';
import { answerText, readAnswers } from './ncl-forms.js?v=3';
import { FAMILY_AGES, FAMILY_LIMIT, FAMILY_RELATIONSHIPS, MEMBER_FIELDS, MEMBER_PLANS } from './ncl-member-form.js?v=2';

const STEPS = [
  { label: 'About you', ids: ['first_name', 'last_name', 'email', 'phone'] },
  { label: 'Background', ids: ['gender', 'age_range', 'occupation', 'connection'] },
  { label: 'Address', ids: ['address_line1', 'address_line2', 'city', 'postcode'] },
  { label: 'Confirm', ids: ['plan_id', 'consent_updates', 'privacy'] },
];
const AS_BUTTONS = new Set(['gender', 'age_range']);
const PAIRS = new Set(['first_name', 'last_name', 'city', 'postcode']);
const EXAMPLES = {
  first_name: 'e.g. Chiamaka', last_name: 'e.g. Okafor', email: 'you@example.com', phone: 'e.g. 07700 900123',
  occupation: 'e.g. Nurse', address_line1: 'House number and street', address_line2: 'Flat or area (optional)',
  city: 'e.g. Leeds', postcode: 'e.g. LS9 7BJ',
};
const SVG = {
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  city: '<path d="M3 21h18M5 21V8l6-3v16M11 21V3l8 4v14M8 10v.01M8 14v.01M15 10v.01M15 14v.01"/>',
  pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  text: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const ICON_FOR = { first_name: 'user', last_name: 'user', email: 'mail', phone: 'phone', occupation: 'work', address_line1: 'home', address_line2: 'home', city: 'city', postcode: 'pin' };
const svg = (name, cls = 'jicon') => h('span', { class: cls, html: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SVG[name]}</svg>` });
const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Puts each question in a step. Questions staff add go in Background, tick boxes in Confirm.
function stepsFor(fields) {
  const steps = STEPS.map((step) => ({ ...step, fields: [] }));
  for (const field of fields) {
    if (field.type === 'heading') continue;
    let index = steps.findIndex((step) => step.ids.includes(field.id));
    if (index < 0) index = field.type === 'consent' ? 3 : 1;
    steps[index].fields.push(field);
  }
  // Keep the built-in order within each step; extra questions follow.
  for (const step of steps) step.fields.sort((a, b) => rank(step, a) - rank(step, b));
  return steps;
}
const rank = (step, field) => (step.ids.includes(field.id) ? step.ids.indexOf(field.id) : field.type === 'consent' ? 100 : 50);

const planPrice = (plan) => {
  if (!(plan.amount_pence > 0)) return '';
  const pounds = plan.amount_pence / 100;
  const amount = `£${Number.isInteger(pounds) ? pounds : pounds.toFixed(2)}`;
  return plan.period_months === 12 ? `${amount} a year` : plan.period_months === 1 ? `${amount} a month` : amount;
};

function control(field, plans) {
  const id = `j-${field.id}`;
  const star = field.required ? h('span', { class: 'jreq', 'aria-hidden': 'true' }, ' *') : null;
  const error = h('p', { class: 'jerror', id: `${id}-error`, hidden: true });
  const help = field.help ? h('p', { class: 'jhelp', id: `${id}-help` }, field.help) : null;
  const described = [field.help && `${id}-help`, `${id}-error`].filter(Boolean).join(' ');
  const wide = !PAIRS.has(field.id) || field.type !== 'short';
  const box = (...children) => h('div', { class: `jf${wide ? ' jf--wide' : ''}`, 'data-q': field.id }, ...children, error);

  const options = field.type === 'plan' ? plans.map((plan) => ({ value: plan.id, label: plan.name, note: plan.description, price: planPrice(plan) })) : field.options || [];
  const buttons = AS_BUTTONS.has(field.id) || ['choice', 'checkboxes', 'plan'].includes(field.type);

  if (field.type === 'consent') {
    return box(h('label', { class: 'jcheck' },
      h('input', { type: 'checkbox', name: field.id, required: field.required, 'aria-describedby': described }),
      h('span', { class: 'jcheck__box', 'aria-hidden': 'true' }, svg('check', 'jcheck__tick')),
      h('span', { class: 'jcheck__text' }, ...linkPrivacy(field.label), star)), help);
  }
  if (buttons && options.length) {
    const multiple = field.type === 'checkboxes';
    const cards = field.type === 'plan';
    return h('fieldset', { class: 'jf jf--wide jgroup', 'data-q': field.id, 'aria-describedby': described },
      h('legend', { class: 'jlabel' }, field.label, star),
      help,
      h('div', { class: `jopts${cards ? ' jopts--cards' : ''}${options.length <= 3 && !cards ? ' jopts--three' : ''}` }, options.map((option) =>
        h('label', { class: 'jopt' },
          h('input', { type: multiple ? 'checkbox' : 'radio', name: field.id, value: option.value }),
          h('span', { class: 'jopt__body' },
            h('span', { class: 'jopt__label' }, option.label),
            option.note && h('span', { class: 'jopt__note' }, option.note),
            option.price && h('span', { class: 'jopt__price' }, option.price)),
          svg('check', 'jopt__tick')))),
      error);
  }
  const label = h('label', { class: 'jlabel', for: id }, field.label, star);
  if (field.type === 'dropdown' || field.type === 'plan' || field.type === 'choice') {
    return box(label, help, h('div', { class: 'jcontrol jcontrol--select' },
      h('select', { class: 'jinput', id, name: field.id, 'aria-describedby': described },
        h('option', { value: '', selected: true, disabled: true }, 'Choose'),
        options.map((option) => h('option', { value: option.value }, option.label)))));
  }
  if (field.type === 'paragraph') {
    return box(label, help, h('div', { class: 'jcontrol' },
      h('textarea', { class: 'jinput jinput--area', id, name: field.id, rows: 4, maxlength: 5000, 'aria-describedby': described })));
  }
  const types = { email: 'email', phone: 'tel', number: 'number', date: 'date' };
  const input = h('input', {
    class: 'jinput', id, name: field.id, type: types[field.type] || 'text', maxlength: field.type === 'number' || field.type === 'date' ? null : 500,
    autocomplete: field.autocomplete || (field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : null),
    placeholder: EXAMPLES[field.id] || field.placeholder || null, 'aria-describedby': described,
    inputmode: field.type === 'phone' ? 'tel' : null, autocapitalize: field.id === 'postcode' ? 'characters' : null,
  });
  if (field.default) input.value = field.default;
  return box(label, help, h('div', { class: 'jcontrol' }, svg(ICON_FOR[field.id] || 'text'), input));
}

// The privacy tick box links "privacy policy" to the page.
function linkPrivacy(text) {
  const match = /privacy policy/i.exec(text || '');
  if (!match) return [text];
  return [text.slice(0, match.index), h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener' }, match[0]), text.slice(match.index + match[0].length)];
}

// What is wrong with one answer, or '' when it is fine.
function problem(field, form) {
  const value = readAnswers(form, [field])[field.id];
  const empty = value === '' || value === false || (Array.isArray(value) && !value.length);
  if (field.required && empty) {
    if (field.type === 'consent') return 'Please tick this box to continue.';
    if (AS_BUTTONS.has(field.id) || ['choice', 'checkboxes', 'plan', 'dropdown'].includes(field.type)) return `Please choose your ${field.label.toLowerCase()}.`;
    return `Please fill in your ${field.label.toLowerCase()}.`;
  }
  if (empty) return '';
  if (field.type === 'email' && !EMAIL.test(value)) return 'Please check the email address. It should look like name@example.com.';
  if (field.id === 'postcode' && !POSTCODE.test(value)) return 'Please check the postcode. It should look like LS9 7BJ.';
  if (field.type === 'number' && !/^-?\d+(\.\d+)?$/.test(value)) return 'Please give a number.';
  return '';
}

function showProblem(form, field, message) {
  const box = form.querySelector(`[data-q="${CSS.escape(field.id)}"]`);
  const error = box?.querySelector('.jerror');
  if (!box || !error) return;
  error.textContent = message;
  error.hidden = !message;
  box.classList.toggle('is-invalid', Boolean(message));
  box.querySelectorAll('input, select, textarea').forEach((el) => (message ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid')));
}

// The other people in a family membership. Shown under the membership types when the chosen type covers a family.
function familySection() {
  let count = 0;
  const list = h('div', { class: 'jfamily__list' });
  const error = h('p', { class: 'jerror', id: 'j-family-error', hidden: true });
  const add = h('button', { class: 'jbtn jbtn--ghost jfamily__add', type: 'button' }, svg('plus', 'jbtn__icon'), 'Add another family member');
  const section = h('fieldset', { class: 'jf jf--wide jfamily', 'data-q': 'family_members', hidden: true, 'aria-describedby': 'j-family-error' },
    h('legend', { class: 'jlabel' }, 'Your family members', h('span', { class: 'jreq', 'aria-hidden': 'true' }, ' *')),
    h('p', { class: 'jhelp' }, 'Add the other people in your family who will be members with you. You are already included.'),
    list, add, error);

  const select = (key, label, options, id) => h('div', { class: 'jf' },
    h('label', { class: 'jlabel', for: id }, label),
    h('div', { class: 'jcontrol jcontrol--select' },
      h('select', { class: 'jinput', id, name: id, 'data-family': key },
        h('option', { value: '', selected: true, disabled: true }, 'Choose'),
        options.map((option) => h('option', { value: option.value }, option.label)))));

  const renumber = () => {
    const people = [...list.children];
    people.forEach((person, i) => {
      person.querySelector('.jperson__title').textContent = `Family member ${i + 1}`;
      person.querySelector('.jperson__remove').hidden = people.length === 1;
    });
    add.hidden = people.length >= FAMILY_LIMIT;
  };
  const addPerson = (focus) => {
    count += 1;
    const id = `j-fam-${count}`;
    const remove = h('button', { class: 'jperson__remove', type: 'button' }, svg('close', 'jbtn__icon'), 'Remove');
    const person = h('div', { class: 'jperson', role: 'group', 'aria-labelledby': `${id}-title` },
      h('div', { class: 'jperson__head' }, h('p', { class: 'jperson__title', id: `${id}-title` }), remove),
      h('div', { class: 'jgrid' },
        h('div', { class: 'jf jf--wide' },
          h('label', { class: 'jlabel', for: `${id}-name` }, 'Full name'),
          h('div', { class: 'jcontrol' }, svg('user'),
            h('input', { class: 'jinput', id: `${id}-name`, name: `${id}-name`, 'data-family': 'name', maxlength: 120, autocomplete: 'off', placeholder: 'e.g. Ngozi Okafor' }))),
        select('relationship', 'Relationship to you', FAMILY_RELATIONSHIPS, `${id}-relationship`),
        select('age_range', 'Age group', FAMILY_AGES, `${id}-age`)));
    remove.addEventListener('click', () => {
      const next = person.nextElementSibling || person.previousElementSibling;
      person.remove();
      renumber();
      next?.querySelector('input')?.focus();
    });
    list.append(person);
    renumber();
    if (focus) person.querySelector('input').focus();
  };
  add.addEventListener('click', () => addPerson(true));

  return {
    section,
    show(on) {
      section.hidden = !on;
      if (on && !list.children.length) addPerson(false);
    },
    read() {
      if (section.hidden) return null;
      return [...list.children].map((person) => Object.fromEntries(
        [...person.querySelectorAll('[data-family]')].map((el) => [el.dataset.family, el.value.trim()])));
    },
    // Marks empty boxes and returns the first one, or null when every person is complete.
    check(showAll = true) {
      if (section.hidden) return null;
      let first = null;
      list.querySelectorAll('[data-family]').forEach((el) => {
        const empty = !el.value.trim();
        if (showAll || el.getAttribute('aria-invalid')) {
          if (empty) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
          el.closest('.jf').classList.toggle('is-invalid', empty);
        }
        if (empty && !first) first = el;
      });
      if (showAll || !error.hidden) {
        error.textContent = first ? 'Please give the full name, relationship and age group for each family member.' : '';
        error.hidden = !first;
      }
      return first;
    },
  };
}

export function startJoin(card, { afterRegistration }) {
  const body = card.querySelector('[data-join-body]');
  let def = { slug: 'membership', fields: MEMBER_FIELDS, submit_label: 'Register' };
  let plans = MEMBER_PLANS;
  let touched = false;
  let current = 0;
  let steps = [];
  let form;
  let family;

  function draw() {
    steps = stepsFor(def.fields);
    const bar = h('span', { class: 'jprogress__fill' });
    const stepper = h('ol', { class: 'jsteps' }, steps.map((step, i) =>
      h('li', { class: 'jsteps__item', 'data-step-dot': i },
        h('span', { class: 'jsteps__dot' }, h('span', { class: 'jsteps__num' }, String(i + 1)), svg('check', 'jsteps__tick')),
        h('span', { class: 'jsteps__label' }, step.label))));
    const live = h('p', { class: 'visually-hidden', 'aria-live': 'polite', 'data-live': '' });
    const panels = steps.map((step, i) => h('section', { class: 'jpanel', 'data-panel': i, hidden: i !== 0, 'aria-labelledby': `jstep-${i}` },
      h('h2', { class: 'visually-hidden', id: `jstep-${i}`, tabindex: '-1' }, `Step ${i + 1} of ${steps.length}: ${step.label}`),
      i === steps.length - 1 && h('div', { class: 'jsummary', 'data-summary': '' }),
      h('div', { class: 'jgrid' }, step.fields.map((field) => control(field, plans)))));
    const back = h('button', { class: 'jbtn jbtn--ghost', type: 'button', 'data-back': '' }, svg('back', 'jbtn__icon'), 'Back');
    const next = h('button', { class: 'jbtn jbtn--primary', type: 'submit', 'data-next': '' }, h('span', { 'data-next-text': '' }, 'Next'), svg('arrow', 'jbtn__icon'));
    const status = h('p', { class: 'jstatus', role: 'status', tabindex: '-1', hidden: true });
    form = h('form', { class: 'jform', novalidate: true, 'aria-labelledby': 'join-title' },
      h('div', { class: 'jprogress' }, stepper, h('span', { class: 'jprogress__track', 'aria-hidden': 'true' }, bar)),
      live,
      ...panels,
      h('div', { class: 'visually-hidden', 'aria-hidden': 'true' },
        h('label', { for: 'j-website' }, 'Leave this empty'),
        h('input', { id: 'j-website', name: 'website', type: 'text', tabindex: '-1', autocomplete: 'off' })),
      status,
      h('div', { class: 'jactions' }, back, next),
      h('p', { class: 'jnote' }, 'Questions marked * are required.'));

    form.addEventListener('input', (event) => {
      touched = true;
      const box = event.target.closest('[data-q]');
      if (box?.classList.contains('is-invalid')) {
        const field = def.fields.find((f) => f.id === box.dataset.q);
        if (field) showProblem(form, field, problem(field, form));
      }
    });
    form.addEventListener('change', () => { touched = true; });
    back.addEventListener('click', () => go(current - 1));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!checkStep(current)) return;
      if (current < steps.length - 1) go(current + 1);
      else send();
    });
    // The family section sits straight after the membership types.
    family = familySection();
    const planBox = form.querySelector('[data-q="plan_id"]');
    if (planBox) planBox.after(family.section);
    const coversFamily = () => Boolean(plans.find((plan) => plan.id === readAnswers(form, def.fields).plan_id)?.covers_family);
    form.addEventListener('change', (event) => { if (event.target.name === 'plan_id') family.show(coversFamily()); });
    form.addEventListener('input', (event) => { if (event.target.dataset.family) family.check(false); });
    form.addEventListener('change', (event) => { if (event.target.dataset.family) family.check(false); });

    body.replaceChildren(form);
    go(current, false);
  }

  function checkStep(index) {
    let first = null;
    for (const field of steps[index].fields) {
      const message = problem(field, form);
      showProblem(form, field, message);
      if (message && !first) first = field;
    }
    const missing = index === steps.length - 1 ? family.check() : null;
    if (!first && missing) { missing.focus(); return false; }
    if (first) {
      form.querySelector(`[data-q="${CSS.escape(first.id)}"] input, [data-q="${CSS.escape(first.id)}"] select, [data-q="${CSS.escape(first.id)}"] textarea`)?.focus();
      return false;
    }
    return true;
  }

  function summary() {
    const answers = readAnswers(form, def.fields);
    return steps.slice(0, -1).map((step, i) => {
      const edit = h('button', { class: 'jsummary__edit', type: 'button' }, svg('edit', 'jbtn__icon'), 'Edit', h('span', { class: 'visually-hidden' }, ` ${step.label.toLowerCase()}`));
      edit.addEventListener('click', () => go(i));
      const rows = step.fields.map((field) => {
        const value = field.type === 'plan' ? plans.find((p) => p.id === answers[field.id])?.name : answerText(field, answers[field.id]);
        return value ? h('div', { class: 'jsummary__row' }, h('dt', {}, field.label), h('dd', {}, value)) : null;
      }).filter(Boolean);
      return h('section', { class: 'jsummary__block' },
        h('div', { class: 'jsummary__head' }, h('h3', {}, step.label), edit),
        h('dl', {}, rows));
    });
  }

  function go(index, focus = true) {
    current = Math.max(0, Math.min(index, steps.length - 1));
    form.querySelectorAll('[data-panel]').forEach((panel) => { panel.hidden = Number(panel.dataset.panel) !== current; });
    form.querySelectorAll('[data-step-dot]').forEach((dot) => {
      const i = Number(dot.dataset.stepDot);
      dot.classList.toggle('is-done', i < current);
      dot.classList.toggle('is-current', i === current);
      if (i === current) dot.setAttribute('aria-current', 'step'); else dot.removeAttribute('aria-current');
    });
    form.querySelector('.jprogress__fill').style.width = `${(current / (steps.length - 1)) * 100}%`;
    form.querySelector('[data-back]').hidden = current === 0;
    const last = current === steps.length - 1;
    form.querySelector('[data-next-text]').textContent = last ? (def.submit_label || 'Register') : 'Next';
    if (last) form.querySelector('[data-summary]').replaceChildren(...summary());
    form.querySelector('[data-live]').textContent = `Step ${current + 1} of ${steps.length}: ${steps[current].label}`;
    if (focus) {
      card.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      form.querySelector(`[data-panel="${current}"] input:not([type=hidden]), [data-panel="${current}"] select, [data-panel="${current}"] textarea`)?.focus({ preventScroll: true });
    }
  }

  async function send() {
    const status = form.querySelector('.jstatus');
    const button = form.querySelector('[data-next]');
    if (form.elements.website.value) return done('Thank you for registering.'); // filled in only by spam robots
    button.disabled = true;
    status.className = 'jstatus jstatus--busy';
    status.textContent = 'Sending your registration…';
    status.hidden = false;
    try {
      const answers = readAnswers(form, def.fields);
      const people = family.read();
      if (people) answers.family_members = people;
      await rest('/rest/v1/rpc/submit_form', { method: 'POST', body: { p_slug: def.slug, p_answers: answers } });
      done(await afterRegistration());
    } catch (error) {
      status.className = 'jstatus jstatus--error';
      status.textContent = `Sorry, that did not go through: ${error.message}`;
      status.focus();
      button.disabled = false;
    }
  }

  function done(message) {
    const panel = h('div', { class: 'jdone', tabindex: '-1' },
      svg('check', 'jdone__icon'),
      h('h2', { class: 'jdone__title' }, 'Thank you for registering'),
      h('p', { class: 'jdone__text' }, message),
      h('a', { class: 'jbtn jbtn--primary', href: 'index.html' }, 'Back to the home page', svg('arrow', 'jbtn__icon')));
    body.replaceChildren(panel);
    panel.focus();
  }

  draw();
  // Swap in the live questions and membership types, unless the visitor has already started.
  Promise.all([
    rest('/rest/v1/forms?select=slug,fields,submit_label&kind=eq.membership&status=eq.published&limit=1').catch(() => []),
    rest('/rest/v1/membership_plans?select=id,name,description,amount_pence,period_months,covers_family&is_active=eq.true&order=sort_order').catch(() => []),
  ]).then(([rows, livePlans]) => {
    if (touched) return;
    if (rows[0]?.fields?.length) def = rows[0];
    if (livePlans.length) plans = livePlans;
    draw();
  });
}
