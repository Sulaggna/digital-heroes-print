import { NextResponse, type NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';
import { razorpayConfig } from '@/lib/razorpay';
import { verifyWebhookSignature } from '@/lib/razorpay-signature';
import { markPaid } from '@/lib/orders';

export const runtime = 'nodejs';
export const maxDuration = 300;

// Backup path: Razorpay calls this even if the customer closes the tab
// before the browser reports success. markPaid is idempotent.
export async function POST(req: NextRequest) {
  const cfg = razorpayConfig();
  if (!cfg?.webhookSecret) return NextResponse.json({ error: 'Webhook not configured' }, { status: 400 });
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get('x-razorpay-signature') ?? '', cfg.webhookSecret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }
  const event = JSON.parse(raw) as { event: string; payload?: { payment?: { entity?: { id: string; order_id: string; amount: number; status: string } } } };
  const p = event.payload?.payment?.entity;
  if ((event.event === 'payment.captured' || event.event === 'order.paid') && p?.order_id && p.status === 'captured') {
    const { data: order } = await supabaseAdmin().from('orders').select('id,total,payment_status').eq('gateway_order_id', p.order_id).maybeSingle();
    if (order && order.payment_status !== 'paid' && order.total === p.amount) {
      await markPaid(order.id, { provider: 'razorpay', gatewayOrderId: p.order_id, gatewayPaymentId: p.id });
    }
  }
  return NextResponse.json({ received: true });
}
