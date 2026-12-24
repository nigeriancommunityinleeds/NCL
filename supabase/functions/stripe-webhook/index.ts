// Receives payment events from Stripe and updates the matching membership payment.
// A confirmed payment makes the member active (see apply_confirmed_payment in the database).
// Needs the STRIPE_WEBHOOK_SECRET secret (whsec_...) from the webhook set up in the Stripe dashboard,
// listening for checkout.session.completed, checkout.session.async_payment_succeeded,
// checkout.session.async_payment_failed and checkout.session.expired.
import { serviceClient } from '../_shared/http.ts';

const TOLERANCE_SECONDS = 300;

async function verifySignature(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(
    header.split(',').map((item) => {
      const [key, ...rest] = item.split('=');
      return [key, rest.join('=')];
    }),
  );
  const timestamp = Number(parts.t);
  const signatures = header
    .split(',')
    .filter((item) => item.startsWith('v1='))
    .map((item) => item.slice(3));
  if (!timestamp || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > TOLERANCE_SECONDS) return false;

  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${payload}`));
  const expected = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');

  return signatures.some((signature) => {
    if (signature.length !== expected.length) return false;
    let difference = 0;
    for (let i = 0; i < expected.length; i += 1) difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
    return difference === 0;
  });
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret) return new Response('Webhook not configured', { status: 503 });

  const payload = await request.text();
  const valid = await verifySignature(payload, request.headers.get('Stripe-Signature') ?? '', secret);
  if (!valid) return new Response('Invalid signature', { status: 400 });

  const event = JSON.parse(payload);
  const session = event.data?.object ?? {};
  const service = serviceClient();

  const paid =
    (event.type === 'checkout.session.completed' && session.payment_status === 'paid') ||
    event.type === 'checkout.session.async_payment_succeeded';
  const failed = event.type === 'checkout.session.async_payment_failed' || event.type === 'checkout.session.expired';

  if (paid) {
    const { data: updated, error } = await service
      .from('payments')
      .update({ status: 'confirmed', stripe_payment_intent: session.payment_intent ?? null, paid_on: new Date().toISOString().slice(0, 10) })
      .eq('stripe_session_id', session.id)
      .neq('status', 'confirmed')
      .select('id');
    if (error) return new Response(`Database error: ${error.message}`, { status: 500 });

    // The pending row is normally written when checkout starts; record it here if that failed.
    if (!updated?.length && session.metadata?.member_id) {
      const { data: existing } = await service.from('payments').select('id').eq('stripe_session_id', session.id).maybeSingle();
      if (!existing) {
        const { error: insertError } = await service.from('payments').insert({
          member_id: session.metadata.member_id,
          plan_id: session.metadata.plan_id ?? null,
          amount_pence: session.amount_total ?? 0,
          method: 'card',
          status: 'confirmed',
          stripe_session_id: session.id,
          stripe_payment_intent: session.payment_intent ?? null,
          paid_on: new Date().toISOString().slice(0, 10),
        });
        if (insertError) return new Response(`Database error: ${insertError.message}`, { status: 500 });
      }
    }
  } else if (failed) {
    await service.from('payments').update({ status: 'failed' }).eq('stripe_session_id', session.id).eq('status', 'pending');
  }

  return new Response(JSON.stringify({ received: true }), { headers: { 'Content-Type': 'application/json' } });
});
