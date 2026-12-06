import { type NextRequest } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';
import { getSettings } from '@/lib/catalog';
import { invoicePdf } from '@/lib/invoice';
import type { Order, OrderItem } from '@/lib/types';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await apiUser();
    const { id } = await params;
    const admin = supabaseAdmin();
    const { data: order } = await admin.from('orders').select('*').eq('id', id).maybeSingle<Order>();
    if (!order || (order.customer_id !== user.id && user.role !== 'admin')) throw new HttpError(404, 'Order not found.');
    const [{ data: items }, { data: customer }, settings] = await Promise.all([
      admin.from('order_items').select('*').eq('order_id', id).order('line_no'),
      admin.from('profiles').select('email,full_name,company').eq('id', order.customer_id).single(),
      getSettings(),
    ]);
    const pdf = await invoicePdf(order, (items ?? []) as OrderItem[], customer!, settings);
    const kind = order.payment_status === 'paid' ? 'invoice' : 'quote';
    return new Response(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${order.order_number}-${kind}.pdf"` } });
  });
}
