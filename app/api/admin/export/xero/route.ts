import { type NextRequest } from 'next/server';
import { apiUser, handle } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';
import { toXeroCsv, type XeroOrder } from '@/lib/xero';

// Paid orders in a date range as a Xero sales-invoice import CSV.
export async function GET(req: NextRequest) {
  return handle(async () => {
    await apiUser('admin');
    const from = req.nextUrl.searchParams.get('from') ?? '2000-01-01';
    const to = req.nextUrl.searchParams.get('to') ?? '2999-12-31';
    const admin = supabaseAdmin();
    const { data } = await admin
      .from('orders')
      .select('order_number,paid_at,created_at,currency,tax_rate,profiles(email,full_name,company),order_items(line_no,product_name,quantity,line_total,config)')
      .eq('payment_status', 'paid')
      .gte('paid_at', `${from}T00:00:00Z`)
      .lte('paid_at', `${to}T23:59:59Z`)
      .order('paid_at');
    const orders: XeroOrder[] = (data ?? []).map((o) => {
      const p = o.profiles as unknown as { email: string; full_name: string | null; company: string | null };
      return { ...o, tax_rate: Number(o.tax_rate), customer: { name: p.company || p.full_name || p.email, email: p.email }, items: (o.order_items as XeroOrder['items']).sort((a, b) => a.line_no - b.line_no) };
    });
    return new Response(toXeroCsv(orders), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="xero-sales-${from}-to-${to}.csv"` } });
  });
}
