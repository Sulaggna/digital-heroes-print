import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getStripe } from '@/lib/stripe';
import { markPaid } from '@/lib/orders';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // reorders auto-approve and render files on payment

// Stripe return URL. Confirms with Stripe directly so the order is paid even
// if the webhook is delayed; markPaid is idempotent.
export default async function Success({ searchParams }: { searchParams: Promise<{ order?: string; session_id?: string }> }) {
  const { order: orderId, session_id } = await searchParams;
  const user = await requireRole('any', '/dashboard');
  if (!orderId) redirect('/dashboard');
  const supabase = await supabaseServer();
  const { data: order } = await supabase.from('orders').select('id,customer_id,payment_status').eq('id', orderId).maybeSingle();
  if (!order || order.customer_id !== user.id) redirect('/dashboard');
  const stripe = getStripe();
  if (stripe && session_id && order.payment_status !== 'paid') {
    const s = await stripe.checkout.sessions.retrieve(session_id);
    if (s.metadata?.order_id === orderId && s.payment_status === 'paid') {
      await markPaid(orderId, { provider: 'stripe', sessionId: s.id, paymentIntent: typeof s.payment_intent === 'string' ? s.payment_intent : undefined });
    }
  }
  redirect(`/dashboard/orders/${orderId}?paid=1`);
}
