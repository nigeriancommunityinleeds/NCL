// Starts a Stripe Checkout payment for a signed-in member's dues and records it as pending.
// The stripe-webhook function confirms it once Stripe reports the money has been paid.
// Needs the STRIPE_SECRET_KEY secret; without it (or with card payments switched off in Settings) it answers 503.
import { callerClient, json, serviceClient, siteUrl, corsHeaders } from '../_shared/http.ts';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(request) });
  if (request.method !== 'POST') return json(request, { error: 'Method not allowed' }, 405);

  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
  const service = serviceClient();

  const { data: setting } = await service.from('settings').select('value').eq('key', 'card_payments_enabled').maybeSingle();
  if (!stripeKey || setting?.value !== 'true') {
    return json(request, { error: 'Card payments are not available yet. Please pay by bank transfer.' }, 503);
  }

  const caller = callerClient(request);
  const { data: auth } = await caller.auth.getUser();
  if (!auth?.user) return json(request, { error: 'Please sign in to My membership first.' }, 401);

  const { data: member } = await service
    .from('members')
    .select('id, email, reference, plan_id, membership_plans (name, amount_pence, period_months)')
    .eq('user_id', auth.user.id)
    .maybeSingle();
  if (!member) return json(request, { error: 'No membership is linked to this sign-in.' }, 404);

  const plan = member.membership_plans as unknown as { name: string; amount_pence: number; period_months: number } | null;
  if (!plan || plan.amount_pence < 100) {
    return json(request, { error: 'The dues for this membership type have not been set yet. Please contact NCL.' }, 409);
  }

  const form = new URLSearchParams({
    mode: 'payment',
    customer_email: member.email,
    client_reference_id: member.id,
    'metadata[member_id]': member.id,
    'metadata[plan_id]': member.plan_id,
    'payment_intent_data[description]': `NCL membership ${member.reference}`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'gbp',
    'line_items[0][price_data][unit_amount]': String(plan.amount_pence),
    'line_items[0][price_data][product_data][name]': `NCL ${plan.name} membership, ${plan.period_months} months`,
    success_url: `${siteUrl()}/account.html?payment=success`,
    cancel_url: `${siteUrl()}/account.html?payment=cancelled`,
  });

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  const session = await response.json();
  if (!response.ok) {
    console.error('Stripe error', session?.error?.message);
    return json(request, { error: 'Card payment could not be started. Please try again later.' }, 502);
  }

  const { error } = await service.from('payments').insert({
    member_id: member.id,
    plan_id: member.plan_id,
    amount_pence: plan.amount_pence,
    method: 'card',
    status: 'pending',
    reference: member.reference,
    stripe_session_id: session.id,
  });
  if (error) console.error('Could not record pending payment', error.message);

  return json(request, { url: session.url });
});
