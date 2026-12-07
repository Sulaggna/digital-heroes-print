import 'server-only';
import { getStripe } from './stripe';
import { razorpayConfig } from './razorpay';
import { env } from './env';
import { supabaseAdmin } from './supabase/server';
import type { Order } from './types';

/** Returns where the browser should go to pay for an order. */
export async function paymentUrl(order: Order, email: string): Promise<string> {
  // Razorpay (and the test-mode fallback) use our own payment page.
  if (razorpayConfig()) return `/checkout/${order.id}`;
  const stripe = getStripe();
  if (!stripe) return `/checkout/${order.id}`; // test mode page
  const { data: items } = await supabaseAdmin().from('order_items').select('product_name,quantity,line_total,config').eq('order_id', order.id).order('line_no');
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: email,
    client_reference_id: order.id,
    metadata: { order_id: order.id, order_number: order.order_number },
    payment_intent_data: { metadata: { order_id: order.id } },
    line_items: (items ?? []).map((i) => ({
      quantity: 1, // line totals already include quantity, volume discount, setup and tax
      price_data: {
        currency: order.currency.toLowerCase(),
        unit_amount: i.line_total,
        product_data: { name: `${i.product_name} × ${i.quantity}`, description: `${i.config.width_mm} × ${i.config.height_mm} mm, ${i.config.material}` },
      },
    })),
    success_url: `${env.siteUrl}/checkout/success?order=${order.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.siteUrl}/dashboard/orders/${order.id}`,
  });
  await supabaseAdmin().from('orders').update({ stripe_session_id: session.id }).eq('id', order.id);
  return session.url!;
}
