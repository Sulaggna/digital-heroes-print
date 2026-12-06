import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { PIPELINE, STATUS_LABEL, STATUS_HELP } from '@/lib/pipeline';
import { money, formatDate } from '@/lib/money';
import type { Order } from '@/lib/types';

export const metadata = { title: 'Pipeline' };

type Row = Order & { profiles: { email: string; full_name: string | null } | null; order_items: { product_name: string; quantity: number; files_ready: boolean }[] };

export default async function Pipeline() {
  const supabase = await supabaseServer();
  const { data } = await supabase
    .from('orders')
    .select('*, profiles(email,full_name), order_items(product_name,quantity,files_ready)')
    .eq('archived', false)
    .neq('status', 'cancelled')
    .order('created_at', { ascending: true })
    .limit(400);
  const orders = (data ?? []) as Row[];
  const ready = (o: Row) => o.order_items.length > 0 && o.order_items.every((i) => i.files_ready);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const revenueMonth = orders.filter((o) => o.payment_status === 'paid' && o.paid_at && new Date(o.paid_at) >= monthStart).reduce((a, o) => a + o.total, 0);
  const kpis = [
    { label: 'Open jobs', value: orders.filter((o) => o.status !== 'completed').length },
    { label: 'Waiting on customer proof', value: orders.filter((o) => o.status === 'proof').length },
    { label: 'Ready to print', value: orders.filter((o) => o.status === 'production' && ready(o)).length },
    { label: 'Paid this month', value: money(revenueMonth) },
  ];
  // Completed column shows the last 2 weeks only; the archive is in the job database.
  const twoWeeks = Date.now() - 14 * 86400000;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold">Pipeline</h1>
        <Link href="/admin/jobs" className="text-sm font-medium text-magenta">Search all jobs</Link>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => <div key={k.label} className="panel p-4"><dt className="text-sm text-ink-soft">{k.label}</dt><dd className="mt-1 font-head text-2xl font-bold">{k.value}</dd></div>)}
      </dl>
      <div className="mt-8 grid auto-cols-[minmax(200px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-4">
        {PIPELINE.map((stage) => {
          const col = orders.filter((o) => o.status === stage && (stage !== 'completed' || new Date(o.completed_at ?? o.updated_at).getTime() > twoWeeks));
          return (
            <section key={stage} className="rounded-tile bg-plate p-3" aria-label={STATUS_LABEL[stage]}>
              <header className="mb-3 flex items-baseline justify-between">
                <h2 className="text-sm font-bold">{STATUS_LABEL[stage]}</h2>
                <span className="text-xs text-ink-soft">{col.length}</span>
              </header>
              <p className="-mt-2 mb-3 text-xs text-ink-faint">{STATUS_HELP[stage]}</p>
              <ul className="space-y-2">
                {col.map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/jobs/${o.id}`} className="block rounded-ctl border border-plate-line bg-paper p-3 text-sm hover:border-ink">
                      <span className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-medium">{o.order_number}</span>
                        {ready(o) ? <span className="whitespace-nowrap rounded-ctl bg-ok/10 px-1.5 text-[11px] font-medium text-ok">Files ready</span> : <span className="whitespace-nowrap text-[11px] text-ink-faint">{o.payment_status === 'unpaid' ? 'Unpaid' : 'Files locked'}</span>}
                      </span>
                      <span className="block truncate text-ink-soft">{o.profiles?.full_name || o.profiles?.email}</span>
                      <span className="block truncate text-xs text-ink-faint">{o.order_items.map((i) => `${i.quantity}× ${i.product_name}`).join(', ')}</span>
                      <span className="mt-1 block text-xs text-ink-faint">{formatDate(o.created_at)}, {money(o.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
