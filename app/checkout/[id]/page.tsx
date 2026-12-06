import { notFound, redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getStripe } from '@/lib/stripe';
import { money } from '@/lib/money';
import { ActionButton } from '@/components/ActionButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payment' };

// Test-mode payment page, used only when Stripe keys are not configured.
export default async function TestCheckout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireRole('any', `/checkout/${id}`);
  const supabase = await supabaseServer();
  const { data: order } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
  if (!order || order.customer_id !== user.id) notFound();
  if (order.payment_status === 'paid') redirect(`/dashboard/orders/${id}`);
  if (getStripe()) redirect(`/dashboard/orders/${id}`);
  return (
    <div className="wrap flex justify-center py-16">
      <div className="crop w-full max-w-md rounded-tile bg-paper p-8">
        <span className="crop-b" aria-hidden="true" />
        <p className="inline-block rounded-ctl bg-yellow px-2 py-0.5 text-xs font-medium">Test mode</p>
        <h1 className="mt-3 text-2xl font-bold">Pay for {order.order_number}</h1>
        <p className="mt-1 font-head text-3xl font-bold">{money(order.total)}</p>
        <p className="mt-3 text-sm text-ink-soft">Stripe is not connected on this deployment, so no card is charged. Confirming marks the order as paid and starts the proof step, exactly as a real payment would.</p>
        <div className="mt-6"><ActionButton url={`/api/orders/${id}/test-payment`} redirectTo={`/dashboard/orders/${id}?paid=1`} busyText="Confirming…">Confirm test payment</ActionButton></div>
      </div>
    </div>
  );
}
