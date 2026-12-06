import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { money, formatDate } from '@/lib/money';
import { StatusPill } from '@/components/PipelineTracker';
import type { Order } from '@/lib/types';

export const metadata = { title: 'Orders' };

export default async function Orders() {
  const user = await requireRole('any', '/dashboard/orders');
  const supabase = await supabaseServer();
  const { data } = await supabase.from('orders').select('*, order_items(product_name,quantity)').eq('customer_id', user.id).order('created_at', { ascending: false });
  const orders = (data ?? []) as (Order & { order_items: { product_name: string; quantity: number }[] })[];
  return (
    <div>
      <h1 className="text-3xl font-bold">Orders</h1>
      {orders.length ? (
        <div className="mt-6 overflow-x-auto">
          <table className="table panel">
            <thead><tr><th>Order</th><th>Items</th><th>Placed</th><th>Status</th><th>Total</th><th>Invoice</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/dashboard/orders/${o.id}`} className="font-medium hover:text-magenta">{o.order_number}</Link>{o.reorder_of && <span className="ml-1 text-xs text-ink-faint">reorder</span>}</td>
                  <td>{o.order_items.map((i) => `${i.quantity} × ${i.product_name}`).join(', ')}</td>
                  <td>{formatDate(o.created_at)}</td>
                  <td><StatusPill status={o.status} />{o.payment_status === 'unpaid' && o.status !== 'cancelled' && <span className="ml-1 text-xs text-bad">unpaid</span>}</td>
                  <td>{money(o.total)}</td>
                  <td><a className="text-magenta" href={`/api/orders/${o.id}/invoice`} target="_blank" rel="noreferrer">{o.payment_status === 'paid' ? 'Invoice' : 'Quote'}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="mt-4 text-ink-soft">No orders yet. <Link href="/products" className="text-magenta">Browse products</Link>.</p>}
    </div>
  );
}
