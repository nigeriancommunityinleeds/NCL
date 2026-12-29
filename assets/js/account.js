// My membership: email-link sign-in, membership status, paying dues and updating contact details.
import { authClient, effectiveStatus, formatDate, METHOD_LABELS, money, PAYMENT_STATUS, showStatus, STATUS_LABELS } from './ncl-auth.js';
import { h, settings } from './ncl-core.js?v=2';

const db = authClient('ncl-member');
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function show(state) {
  $$('[data-state]').forEach((element) => { element.hidden = element.dataset.state !== state; });
}

function fill(selector, text) {
  $$(selector).forEach((element) => { element.textContent = text; });
}

async function loadMember(user) {
  fill('[data-signed-in-email]', user.email);
  await db.rpc('claim_membership');

  const { data: member, error } = await db
    .from('members')
    .select('*, membership_plans (name, amount_pence, period_months)')
    .maybeSingle();
  if (error) throw error;
  if (!member) return show('no-member');

  const status = effectiveStatus(member);
  const plan = member.membership_plans;
  fill('[data-member-name]', `${member.first_name} ${member.last_name}`);
  fill('[data-member-reference]', member.reference);
  fill('[data-member-plan]', plan?.name ?? member.plan_id);
  fill('[data-member-joined]', member.joined_on ? formatDate(member.joined_on) : 'Once your first payment is confirmed');
  fill('[data-member-expires]', member.expires_on ? formatDate(member.expires_on) : 'Not paid yet');
  const badge = $('[data-member-status]');
  badge.textContent = STATUS_LABELS[status] ?? status;
  badge.className = `badge badge--${status}`;

  $('[data-dues-text]').textContent = plan?.amount_pence
    ? `Your ${plan.name.toLowerCase()} membership is ${money(plan.amount_pence)} for ${plan.period_months} months.`
    : 'NCL has not published the dues for your membership type yet. You can still tell us below if you have paid.';

  // Details form
  const details = $('[data-details]');
  for (const name of ['phone', 'occupation', 'address_line1', 'address_line2', 'city', 'postcode']) details.elements[name].value = member[name] ?? '';
  details.elements.consent_updates.checked = member.consent_updates;

  // Payments
  const { data: payments } = await db.from('payments').select('*').order('created_at', { ascending: false });
  $('[data-payments]').replaceChildren(
    ...(payments ?? []).map((payment) =>
      h('tr', {},
        h('td', {}, formatDate(payment.paid_on || payment.created_at)),
        h('td', {}, METHOD_LABELS[payment.method] ?? payment.method),
        h('td', {}, payment.amount_pence ? money(payment.amount_pence) : ''),
        h('td', {}, payment.period_end ? `Until ${formatDate(payment.period_end)}` : ''),
        h('td', {}, h('span', { class: `badge badge--${payment.status}` }, PAYMENT_STATUS[payment.status] ?? payment.status)))),
  );
  $('[data-no-payments]').hidden = Boolean(payments?.length);
  const waiting = payments?.some((payment) => payment.status === 'pending' && payment.method !== 'card');
  const report = $('[data-report-payment]');
  report.hidden = waiting;
  if (waiting) {
    const message = $('[data-payment-message]');
    message.textContent = 'Thank you: we have your payment details and will confirm once it reaches our account.';
    message.hidden = false;
  }

  // Bank details and card option
  const values = await settings().catch(() => ({}));
  const bank = [
    ['Account name', values.bank_account_name],
    ['Bank', values.bank_name],
    ['Sort code', values.bank_sort_code],
    ['Account number', values.bank_account_number],
  ].filter(([, text]) => text);
  const hasBank = Boolean(values.bank_sort_code && values.bank_account_number);
  $('[data-bank-details]').replaceChildren(...bank.map(([label, text]) => h('div', {}, h('dt', {}, label), h('dd', {}, text))));
  $('[data-bank-details]').hidden = !hasBank;
  $('[data-bank-missing]').hidden = hasBank;
  $('[data-card-option]').hidden = !(values.card_payments_enabled === 'true' && plan?.amount_pence >= 100);

  show('member');
}

async function start() {
  const params = new URLSearchParams(location.search);
  const { data } = await db.auth.getSession();
  const user = data.session?.user;
  if (!user) {
    show('signed-out');
    const pending = sessionStorage.getItem(CODE_EMAIL_KEY);
    if (pending) showCodeStep(pending);
    return;
  }

  try {
    await loadMember(user);
  } catch (error) {
    show('signed-out');
    showStatus($('[data-signin] [data-form-status]'), 'error', `We could not load your membership: ${error.message}`);
  }

  const message = $('[data-payment-message]');
  if (params.get('payment') === 'success') {
    message.textContent = 'Thank you for your payment. Your membership will show as active in a moment: refresh this page if it has not changed.';
    message.hidden = false;
  } else if (params.get('payment') === 'cancelled') {
    message.textContent = 'The card payment was cancelled. Nothing has been taken.';
    message.hidden = false;
  }
}

// Sign in with a code sent to the member's email
const CODE_EMAIL_KEY = 'ncl-code-email';

function showCodeStep(email) {
  sessionStorage.setItem(CODE_EMAIL_KEY, email);
  $('[data-code-email]').textContent = email;
  $('[data-signin]').hidden = true;
  $('[data-signin-code]').hidden = false;
  $('[data-signin-code] input').focus();
}

$('[data-signin]').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('[data-form-status]', form);
  if (!form.reportValidity()) return;
  showStatus(status, 'busy', 'Sending…');
  const email = form.elements.email.value.trim().toLowerCase();
  // The email has a 6-digit code (custom template) and a link; either one signs in.
  const { error } = await db.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: new URL('account.html', location.href).href } });
  if (error) return showStatus(status, 'error', /rate|seconds|too many/i.test(error.message) ? 'A code was sent a moment ago. Wait a minute, then try again.' : `Sorry, we could not send the code: ${error.message}`);
  status.hidden = true;
  showCodeStep(email);
});

$('[data-signin-code]').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('[data-form-status]', form);
  if (!form.reportValidity()) return;
  showStatus(status, 'busy', 'Checking…');
  const email = sessionStorage.getItem(CODE_EMAIL_KEY) ?? '';
  const { data, error } = await db.auth.verifyOtp({ email, token: form.elements.code.value.replace(/\D/g, ''), type: 'email' });
  if (error) return showStatus(status, 'error', 'That code did not work. Check you typed the newest code, or send a new one.');
  sessionStorage.removeItem(CODE_EMAIL_KEY);
  status.hidden = true;
  form.reset();
  await loadMember(data.user);
});

$('[data-code-back]').addEventListener('click', () => {
  sessionStorage.removeItem(CODE_EMAIL_KEY);
  $('[data-signin-code]').hidden = true;
  $('[data-signin]').hidden = false;
  $('[data-signin] input').focus();
});

$$('[data-sign-out]').forEach((button) => button.addEventListener('click', async () => {
  await db.auth.signOut();
  location.replace('account.html');
}));

// Tell NCL about a bank payment
$('[data-report-payment]').elements.paid_on.valueAsDate = new Date();
$('[data-report-payment]').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('[data-form-status]', form);
  if (!form.reportValidity()) return;
  showStatus(status, 'busy', 'Sending…');
  const { error } = await db.rpc('report_bank_payment', {
    p_method: form.elements.method.value,
    p_paid_on: form.elements.paid_on.value,
    p_note: form.elements.note.value.trim(),
  });
  if (error) return showStatus(status, 'error', error.message);
  showStatus(status, 'ok', 'Thank you. We will confirm your payment once it reaches our account.');
  const { data } = await db.auth.getSession();
  await loadMember(data.session.user);
});

// Card payment through Stripe
$('[data-pay-card]').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  const { data, error } = await db.functions.invoke('create-checkout', { method: 'POST', body: {} });
  if (data?.url) {
    location.assign(data.url);
    return;
  }
  button.disabled = false;
  const reason = (await error?.context?.json?.().catch(() => null))?.error ?? data?.error ?? 'Card payment is not available right now.';
  const message = $('[data-payment-message]');
  message.textContent = reason;
  message.hidden = false;
});

// Update contact details
$('[data-details]').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $('[data-form-status]', form);
  if (!form.reportValidity()) return;
  showStatus(status, 'busy', 'Saving…');
  const { error } = await db.rpc('update_my_details', {
    p_phone: form.elements.phone.value,
    p_occupation: form.elements.occupation.value,
    p_address_line1: form.elements.address_line1.value,
    p_address_line2: form.elements.address_line2.value,
    p_city: form.elements.city.value,
    p_postcode: form.elements.postcode.value,
    p_consent_updates: form.elements.consent_updates.checked,
  });
  showStatus(status, error ? 'error' : 'ok', error ? error.message : 'Your details are saved.');
});

start();
