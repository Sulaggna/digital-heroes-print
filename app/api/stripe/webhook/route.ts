import { NextResponse, type NextRequest } from 'next/server';
import { getStripe } from '@/lib/stripe';
import { serverEnv } from '@/lib/env';
import { markPaid } from '@/lib/orders';

export const runtime = 'nodejs';
export const maxDuration = 300; // reorders auto-approve and render files on payment

// Stripe → us. Signature-verified; markPaid is idempotent, so retries are safe.
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const secret = serverEnv().stripeWebhookSecret;
  if (!stripe || !secret) return NextResponse.json({ error: 'Stripe is not configured' }, { status: 400 });
  const raw = await req.text();
  let event;
  try {
    event = stripe.webhooks.constructEvent(raw, req.headers.get('stripe-signature') ?? '', secret);
  } catch {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object;
    const orderId = s.metadata?.order_id;
    if (orderId && s.payment_status === 'paid') {
      await markPaid(orderId, { provider: 'stripe', sessionId: s.id, paymentIntent: typeof s.payment_intent === 'string' ? s.payment_intent : undefined });
    }
  }
  return NextResponse.json({ received: true });
}
