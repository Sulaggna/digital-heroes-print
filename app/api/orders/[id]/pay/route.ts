import { NextResponse, type NextRequest } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { paymentUrl } from '@/lib/checkout';
import type { Order } from '@/lib/types';

// Resume payment for an unpaid order (e.g. the customer left Stripe checkout).
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await apiUser();
    const { id } = await params;
    const supabase = await supabaseServer();
    const { data: order } = await supabase.from('orders').select('*').eq('id', id).maybeSingle<Order>();
    if (!order || order.customer_id !== user.id) throw new HttpError(404, 'Order not found.');
    if (order.payment_status === 'paid') throw new HttpError(409, 'This order is already paid.');
    if (order.status === 'cancelled') throw new HttpError(409, 'This order was cancelled.');
    return NextResponse.json({ url: await paymentUrl(order, user.email) });
  });
}
