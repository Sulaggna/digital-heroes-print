import { notFound, redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getStripe } from '@/lib/stripe';
import { razorpayConfig } from '@/lib/razorpay';
import { money } from '@/lib/money';
import { ActionButton } from '@/components/ActionButton';
import { RazorpayCheckout } from '@/components/RazorpayCheckout';
import type { Order, OrderItem } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payment' };

// Payment page. Razorpay when configured; otherwise a clearly labelled
// simulated payment so the flow can still be demonstrated.
export default async function Checkout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireRole('any', `/checkout/${id}`);
  const supabase = await supabaseServer();
  const { data: order } = await supabase.from('orders').select('*').eq('id', id).maybeSingle<Order>();
  if (!order || order.customer_id !== user.id) notFound();
  if (order.payment_status === 'paid') redirect(`/dashboard/orders/${id}`);
  const rz = razorpayConfig();
  if (!rz && getStripe()) redirect(`/dashboard/orders/${id}`);
  const { data: items } = await supabase.from('order_items').select('*').eq('order_id', id).order('line_no');

  return (
    <div className="wrap grid gap-8 py-12 lg:grid-cols-[1fr_400px]">
      <section aria-labelledby="summary">
        <p className="text-sm text-ink-soft">Checkout</p>
        <h1 id="summary" className="text-3xl font-bold">Pay for order {order.order_number}</h1>
        <ul className="mt-6 space-y-3">
          {((items ?? []) as OrderItem[]).map((i) => (
            <li key={i.id} className="panel flex justify-between gap-4 p-4 text-sm">
              <div>
                <p className="font-medium">{i.product_name}</p>
                <p className="text-ink-soft">{i.config.width_mm} × {i.config.height_mm} mm, {i.config.material}, {i.quantity.toLocaleString('en-IN')} pieces</p>
              </div>
              <p className="font-medium">{money(i.line_total)}</p>
            </li>
          ))}
        </ul>
        <dl className="panel mt-4 max-w-sm space-y-1 p-4 text-sm">
          <div className="flex justify-between"><dt className="text-ink-soft">Excluding {order.tax_label}</dt><dd>{money(order.subtotal_ex_tax)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink-soft">{order.tax_label} {Number(order.tax_rate)}%</dt><dd>{money(order.tax_total)}</dd></div>
          <div className="flex justify-between border-t border-plate-line pt-1 font-medium"><dt>Total</dt><dd>{money(order.total)}</dd></div>
        </dl>
        <p className="mt-4 max-w-lg text-sm text-ink-soft">After payment we generate your proof straight away. Nothing is printed until you approve it.</p>
      </section>

      <aside className="crop h-fit rounded-tile bg-paper p-6">
        <span className="crop-b" aria-hidden="true" />
        <p className="text-sm text-ink-soft">Amount due</p>
        <p className="font-head text-4xl font-bold">{money(order.total)}</p>
        <div className="mt-5">
          {rz ? (
            <RazorpayCheckout orderId={order.id} orderNumber={order.order_number} total={order.total} testMode={rz.keyId.startsWith('rzp_test_')} />
          ) : (
            <div className="space-y-3">
              <p className="inline-block rounded-ctl bg-yellow px-2 py-0.5 text-xs font-medium">Simulated payment</p>
              <p className="text-sm text-ink-soft">No payment gateway is connected on this deployment, so no card is charged. Confirming marks the order as paid and starts the proof step.</p>
              <ActionButton url={`/api/orders/${id}/test-payment`} redirectTo={`/dashboard/orders/${id}?paid=1`} busyText="Confirming…">Confirm simulated payment</ActionButton>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
