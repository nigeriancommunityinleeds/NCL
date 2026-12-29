// Draws a form made in the admin form builder, and reads its answers back.
// Used by form.html?f=slug, the membership page and the admin preview. No side effects.
import { h } from './ncl-core.js?v=2';

export const FIELD_TYPES = {
  short: 'Short answer',
  paragraph: 'Paragraph',
  email: 'Email',
  phone: 'Phone',
  number: 'Number',
  date: 'Date',
  choice: 'Multiple choice (one answer)',
  checkboxes: 'Checkboxes (several answers)',
  dropdown: 'Dropdown',
  consent: 'Tick box (agree)',
  heading: 'Section heading',
  plan: 'Membership type',
};

const INPUT_TYPES = { short: 'text', email: 'email', phone: 'tel', number: 'number', date: 'date' };
const AUTOCOMPLETE = { email: 'email', phone: 'tel' };

// Links typed as [words](https://…) in help text or a tick-box label become real links; everything else stays text.
function withLinks(text) {
  const parts = [];
  let last = 0;
  const pattern = /\[([^\]]{1,120})\]\(((?:https:\/\/|mailto:)[^\s)]+|[a-z0-9-]+\.html(?:#[a-z0-9-]+)?)\)/gi;
  for (const match of String(text || '').matchAll(pattern)) {
    parts.push(text.slice(last, match.index));
    const external = /^https:/i.test(match[2]);
    parts.push(h('a', { href: match[2], ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, match[1]));
    last = match.index + match[0].length;
  }
  parts.push(String(text || '').slice(last));
  return parts.filter((part) => part !== '');
}

// A field privacy label written before links were supported: link "privacy policy" to the page.
const privacyLinked = (field) => (field.maps_to === 'privacy' && !/\]\(/.test(field.label || '')
  ? String(field.label).replace(/privacy policy/i, '[privacy policy](privacy.html)')
  : field.label);

export function renderFields(fields, { prefix = 'q', plans = [] } = {}) {
  return fields.map((field) => {
    const id = `${prefix}-${field.id}`;
    const required = Boolean(field.required);
    const star = required ? ' *' : '';
    const help = field.help && h('small', { class: 'form-help', id: `${id}-help` }, withLinks(field.help));
    const describedBy = field.help ? { 'aria-describedby': `${id}-help` } : {};
    const wide = field.width !== 'half' || ['paragraph', 'choice', 'checkboxes', 'consent', 'heading'].includes(field.type);
    const box = (...children) => h('div', { class: `form-field${wide ? ' form-field--wide' : ''}`, 'data-field': field.id }, ...children);

    if (field.type === 'heading') {
      return h('div', { class: 'form-field form-field--wide form-section' },
        h('h3', { class: 'form-section__title' }, field.label),
        field.help && h('p', { class: 'form-help' }, withLinks(field.help)));
    }
    if (field.type === 'consent') {
      return box(h('label', { class: 'check' },
        h('input', { type: 'checkbox', name: field.id, required, ...describedBy }),
        h('span', {}, withLinks(privacyLinked(field)), star)), help);
    }
    if (field.type === 'choice' || field.type === 'checkboxes') {
      const multiple = field.type === 'checkboxes';
      return h('fieldset', { class: 'form-field form-field--wide form-choices', 'data-field': field.id, ...describedBy },
        h('legend', {}, field.label, star),
        help,
        h('div', { class: 'form-choices__list' }, (field.options || []).map((option, i) =>
          h('label', { class: 'check' },
            h('input', { type: multiple ? 'checkbox' : 'radio', name: field.id, value: option.value, required: required && !multiple && i === 0 ? true : null }),
            h('span', {}, option.label)))));
    }
    if (field.type === 'dropdown' || field.type === 'plan') {
      const options = field.type === 'plan' ? plans.map((plan) => ({ value: plan.id, label: plan.name })) : field.options || [];
      return box(h('label', { for: id }, field.label, star),
        h('select', { class: 'field', id, name: field.id, required, ...describedBy },
          h('option', { value: '', selected: true, disabled: true }, field.type === 'plan' ? 'Choose a membership type' : 'Choose'),
          options.map((option) => h('option', { value: option.value }, option.label))),
        help);
    }
    if (field.type === 'paragraph') {
      return box(h('label', { for: id }, field.label, star),
        h('textarea', { class: 'field', id, name: field.id, rows: 5, maxlength: 5000, required, placeholder: field.placeholder || null, ...describedBy }),
        help);
    }
    const control = h('input', {
      class: 'field', id, name: field.id, type: INPUT_TYPES[field.type] || 'text', required, maxlength: field.type === 'number' || field.type === 'date' ? null : 500,
      autocomplete: field.autocomplete || AUTOCOMPLETE[field.type] || null, placeholder: field.placeholder || null, ...describedBy,
    });
    if (field.default) control.setAttribute('value', field.default);
    return box(h('label', { for: id }, field.label, star), control, help);
  });
}

// The whole set of questions in one grid.
export function renderForm(fields, options = {}) {
  return h('div', { class: 'form-grid' }, renderFields(fields, options));
}

export function readAnswers(form, fields) {
  const answers = {};
  for (const field of fields) {
    if (field.type === 'heading') continue;
    if (field.type === 'checkboxes') answers[field.id] = [...form.querySelectorAll(`input[name="${CSS.escape(field.id)}"]:checked`)].map((box) => box.value);
    else if (field.type === 'consent') answers[field.id] = Boolean(form.elements[field.id]?.checked);
    else if (field.type === 'choice') answers[field.id] = form.querySelector(`input[name="${CSS.escape(field.id)}"]:checked`)?.value ?? '';
    else answers[field.id] = (form.elements[field.id]?.value ?? '').trim();
  }
  return answers;
}

// Shows a readable answer: option labels instead of stored values, Yes or No for tick boxes.
export function answerText(field, value) {
  if (value === undefined || value === null || value === '') return '';
  const label = (v) => (field.options || []).find((option) => option.value === v)?.label ?? v;
  if (Array.isArray(value)) return value.map(label).join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (field.type === 'choice' || field.type === 'dropdown') return label(value);
  return String(value);
}
