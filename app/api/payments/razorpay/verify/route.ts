import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';
import { capturePayment, fetchPayment, razorpayConfig } from '@/lib/razorpay';
import { verifyCheckoutSignature } from '@/lib/razorpay-signature';
import { markPaid } from '@/lib/orders';
import type { Order } from '@/lib/types';

export const maxDuration = 300; // marking paid renders proofs (and print files for reorders)

// Step 2: Razorpay Checkout returns ids + an HMAC signature. We verify the
// signature with our secret, then confirm with Razorpay's API that the
// payment really exists, belongs to this order and is for the full amount.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await apiUser();
    const cfg = razorpayConfig();
    if (!cfg) throw new HttpError(503, 'Online payment is not configured.');
    const parsed = z.object({
      orderId: z.string().uuid(),
      razorpay_order_id: z.string().min(1),
      razorpay_payment_id: z.string().min(1),
      razorpay_signature: z.string().min(1),
    }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Incomplete payment response.');
    const b = parsed.data;

    const admin = supabaseAdmin();
    const { data: order } = await admin.from('orders').select('*').eq('id', b.orderId).maybeSingle<Order>();
    if (!order || order.customer_id !== user.id) throw new HttpError(404, 'Order not found.');
    if (order.payment_status === 'paid') return NextResponse.json({ ok: true, already: true });
    if (order.gateway_order_id !== b.razorpay_order_id) throw new HttpError(400, 'This payment is for a different order.');
    if (!verifyCheckoutSignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature, cfg.keySecret)) {
      throw new HttpError(400, 'Payment signature did not match. You have not been charged twice; contact us if money left your account.');
    }

    let payment = await fetchPayment(b.razorpay_payment_id);
    if (payment.order_id !== b.razorpay_order_id || payment.amount !== order.total) throw new HttpError(400, 'Payment amount does not match the order.');
    if (payment.status === 'authorized') payment = await capturePayment(payment.id, payment.amount, payment.currency);
    if (payment.status !== 'captured') throw new HttpError(402, `Payment is ${payment.status}${payment.error_description ? `: ${payment.error_description}` : ''}.`);

    await markPaid(order.id, { provider: 'razorpay', gatewayOrderId: b.razorpay_order_id, gatewayPaymentId: payment.id });
    return NextResponse.json({ ok: true });
  });
}
