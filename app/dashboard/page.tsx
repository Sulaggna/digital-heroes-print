import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { money, formatDate } from '@/lib/money';
import { thumbSvg } from '@/lib/thumb';
import { Thumb } from '@/components/Thumb';
import { StatusPill } from '@/components/PipelineTracker';
import { ActionButton } from '@/components/ActionButton';
import type { Design, Order, Proof } from '@/lib/types';

export const metadata = { title: 'Your account' };

export default async function Overview({ searchParams }: { searchParams: Promise<{ verified?: string }> }) {
  const { verified } = await searchParams;
  const user = await requireRole('any', '/dashboard');
  const supabase = await supabaseServer();
  const [{ data: orders }, { data: proofs }, { data: designs }] = await Promise.all([
    supabase.from('orders').select('*').eq('customer_id', user.id).order('created_at', { ascending: false }).limit(50),
    supabase.from('proofs').select('*, order_items(product_name,line_no), orders!inner(order_number,customer_id)').eq('orders.customer_id', user.id).eq('status', 'pending').order('created_at', { ascending: false }),
    supabase.from('designs').select('*, products(slug,name)').eq('customer_id', user.id).eq('is_saved', true).order('updated_at', { ascending: false }).limit(3),
  ]);
  const list = (orders ?? []) as Order[];
  const reorderable = list.filter((o) => ['production', 'completed'].includes(o.status)).slice(0, 3);
  const paid = list.filter((o) => o.payment_status === 'paid');
  const profileFields = [user.full_name, user.company, user.phone];
  const complete = profileFields.filter(Boolean).length;
  const designThumbs = await Promise.all(((designs ?? []) as Design[]).map(async (d) => ({ d, svg: await thumbSvg(d.document) })));

  return (
    <div className="space-y-10">
      {verified === '1' && <p className="rounded-ctl bg-ok/10 p-3 text-sm text-ok" role="status">Your email address is verified. Welcome to Digital Heroes Print.</p>}
      <h1 className="text-3xl font-bold">Your account</h1>

      <section aria-labelledby="proofs-h">
        <h2 id="proofs-h" className="text-xl font-bold">Proofs waiting for you</h2>
        {proofs?.length ? (
          <ul className="mt-3 space-y-2">
            {(proofs as (Proof & { order_items: { product_name: string; line_no: number }; orders: { order_number: string } })[]).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-tile border-l-4 border-magenta bg-paper p-4">
                <div>
                  <p className="font-medium">{p.orders.order_number}, line {p.order_items.line_no}: {p.order_items.product_name}</p>
                  <p className="text-sm text-ink-soft">Proof v{p.version} issued {formatDate(p.created_at, true)}</p>
                </div>
                <Link href={`/dashboard/orders/${p.order_id}`} className="btn-primary">Review proof v{p.version}</Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-ink-soft">Nothing to approve right now.</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5" aria-labelledby="acc-h">
          <h2 id="acc-h" className="text-lg font-bold">Account and profile</h2>
          <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
            <dt className="text-ink-soft">Email</dt><dd className="truncate">{user.email}</dd>
            <dt className="text-ink-soft">Member since</dt><dd>{formatDate(user.created_at)}</dd>
            <dt className="text-ink-soft">Orders placed</dt><dd>{paid.length}</dd>
            <dt className="text-ink-soft">Profile</dt><dd>{complete === 3 ? 'Complete' : `${complete} of 3 details added`}</dd>
          </dl>
          {complete < 3 && <Link href="/dashboard/profile" className="mt-3 inline-block text-sm font-medium text-magenta">Add your company and phone</Link>}
        </section>

        <section className="panel p-5" aria-labelledby="re-h">
          <h2 id="re-h" className="text-lg font-bold">Reorder in one click</h2>
          {reorderable.length ? (
            <ul className="mt-3 space-y-2">
              {reorderable.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>{o.order_number}, {formatDate(o.created_at)}, {money(o.total)}</span>
                  <ActionButton url={`/api/orders/${o.id}/reorder`} className="btn-ghost py-1.5" busyText="Preparing…">Reorder</ActionButton>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-ink-soft">Approved orders appear here so you can repeat them without redesigning.</p>}
        </section>
      </div>

      <section aria-labelledby="orders-h">
        <div className="flex items-end justify-between">
          <h2 id="orders-h" className="text-xl font-bold">Recent orders</h2>
          <Link href="/dashboard/orders" className="text-sm font-medium text-magenta">All orders</Link>
        </div>
        {list.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="table panel">
              <thead><tr><th>Order</th><th>Placed</th><th>Status</th><th>Total</th><th>Invoice</th></tr></thead>
              <tbody>
                {list.slice(0, 5).map((o) => (
                  <tr key={o.id}>
                    <td><Link href={`/dashboard/orders/${o.id}`} className="font-medium hover:text-magenta">{o.order_number}</Link></td>
                    <td>{formatDate(o.created_at)}</td>
                    <td><StatusPill status={o.status} /></td>
                    <td>{money(o.total)}</td>
                    <td>{o.payment_status === 'paid' ? <a className="text-magenta" href={`/api/orders/${o.id}/invoice`} target="_blank" rel="noreferrer">Download</a> : <span className="text-ink-faint">Unpaid</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-2 text-sm text-ink-soft">No orders yet. <Link href="/products" className="text-magenta">Start with a product</Link>.</p>}
      </section>

      <section aria-labelledby="designs-h">
        <div className="flex items-end justify-between">
          <h2 id="designs-h" className="text-xl font-bold">Saved designs</h2>
          <Link href="/dashboard/designs" className="text-sm font-medium text-magenta">All designs</Link>
        </div>
        {designThumbs.length ? (
          <ul className="mt-3 grid gap-4 sm:grid-cols-3">
            {designThumbs.map(({ d, svg }) => (
              <li key={d.id} className="panel p-3">
                <Thumb svg={svg} label={d.name} className="h-28 w-full" />
                <p className="mt-2 truncate text-sm font-medium">{d.name}</p>
                <p className="text-xs text-ink-soft">{d.config.width_mm} × {d.config.height_mm} mm, qty {d.config.quantity}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-ink-soft">Designs you save appear here.</p>}
      </section>
    </div>
  );
}
