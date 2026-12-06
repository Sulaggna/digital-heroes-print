import { NextResponse, type NextRequest } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getStripe } from '@/lib/stripe';
import { markPaid } from '@/lib/orders';

export const maxDuration = 300; // reorders auto-approve and render files on payment

// Only available when Stripe is NOT configured, so the full flow can be tested end to end.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await apiUser();
    if (getStripe()) throw new HttpError(403, 'Test payments are disabled because Stripe is configured.');
    const { id } = await params;
    const supabase = await supabaseServer();
    const { data: order } = await supabase.from('orders').select('id,customer_id').eq('id', id).maybeSingle();
    if (!order || order.customer_id !== user.id) throw new HttpError(404, 'Order not found.');
    await markPaid(id, { provider: 'test' });
    return NextResponse.json({ ok: true });
  });
}
