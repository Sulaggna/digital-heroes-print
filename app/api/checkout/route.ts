import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { createOrder } from '@/lib/orders';
import { paymentUrl } from '@/lib/checkout';

// Cart → order (status "quote") → payment.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await apiUser();
    const parsed = z.object({ note: z.string().max(1000).optional() }).safeParse(await req.json().catch(() => ({})));
    const supabase = await supabaseServer();
    const { data: cart } = await supabase.from('cart_items').select('design_id').eq('customer_id', user.id).order('created_at');
    if (!cart?.length) throw new HttpError(400, 'Your cart is empty.');
    const order = await createOrder(user, cart.map((c) => c.design_id), { note: parsed.success ? parsed.data.note : undefined });
    return NextResponse.json({ orderId: order.id, url: await paymentUrl(order, user.email) });
  });
}
