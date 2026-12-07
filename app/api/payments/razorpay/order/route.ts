import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';
import { createOrder, razorpayConfig } from '@/lib/razorpay';
import type { Order } from '@/lib/types';

// Step 1 of a Razorpay payment: create (or reuse) a Razorpay order for the
// exact server-side total of one of the caller's unpaid orders.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await apiUser();
    const cfg = razorpayConfig();
    if (!cfg) throw new HttpError(503, 'Online payment is not configured.');
    const parsed = z.object({ orderId: z.string().uuid() }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Missing order.');
    const admin = supabaseAdmin();
    const { data: order } = await admin.from('orders').select('*').eq('id', parsed.data.orderId).maybeSingle<Order>();
    if (!order || order.customer_id !== user.id) throw new HttpError(404, 'Order not found.');
    if (order.payment_status === 'paid') throw new HttpError(409, 'This order is already paid.');
    if (order.status === 'cancelled') throw new HttpError(409, 'This order was cancelled.');

    let rzOrderId = order.gateway === 'razorpay' ? order.gateway_order_id : null;
    if (!rzOrderId) {
      const rz = await createOrder(order.total, order.currency, order.order_number, { order_id: order.id, order_number: order.order_number });
      rzOrderId = rz.id;
      await admin.from('orders').update({ gateway: 'razorpay', gateway_order_id: rz.id }).eq('id', order.id);
    }
    const { data: profile } = await admin.from('profiles').select('full_name,email,phone').eq('id', user.id).single();
    return NextResponse.json({
      keyId: cfg.keyId,
      razorpayOrderId: rzOrderId,
      amount: order.total,
      currency: order.currency,
      orderNumber: order.order_number,
      prefill: { name: profile?.full_name ?? '', email: profile?.email ?? user.email, contact: profile?.phone ?? '' },
    });
  });
}
