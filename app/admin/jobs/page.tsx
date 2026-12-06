import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { getDivisions } from '@/lib/catalog';
import { PIPELINE, STATUS_LABEL } from '@/lib/pipeline';
import { money, formatDate } from '@/lib/money';
import { StatusPill } from '@/components/PipelineTracker';
import type { Order } from '@/lib/types';

export const metadata = { title: 'Job database' };

type Row = Order & { profiles: { email: string; full_name: string | null; company: string | null } | null; order_items: { product_name: string; division_slug: string; quantity: number; files_ready: boolean }[] };

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const divisions = await getDivisions();

  // Product type filter is applied through an inner join on order_items.
  const sel = sp.product
    ? '*, profiles!inner(email,full_name,company), order_items!inner(product_name,division_slug,quantity,files_ready)'
    : '*, profiles!inner(email,full_name,company), order_items(product_name,division_slug,quantity,files_ready)';
  let q = supabase.from('orders').select(sel).order('created_at', { ascending: false }).limit(200);
  if (sp.status) q = q.eq('status', sp.status);
  if (sp.product) q = q.eq('order_items.division_slug', sp.product);
  if (sp.from) q = q.gte('created_at', `${sp.from}T00:00:00`);
  if (sp.to) q = q.lte('created_at', `${sp.to}T23:59:59`);
  if (sp.archive === 'only') q = q.eq('archived', true);
  else if (sp.archive !== 'all') q = q.eq('archived', false);
  if (sp.q) {
    const term = sp.q.replace(/[%,()]/g, '').trim();
    if (/^dh\d+$/i.test(term)) q = q.ilike('order_number', `%${term}%`);
    else q = q.or(`email.ilike.%${term}%,full_name.ilike.%${term}%,company.ilike.%${term}%`, { referencedTable: 'profiles' });
  }
  const { data, error } = await q;
  const rows = (data ?? []) as unknown as Row[];

  return (
    <div>
      <h1 className="text-3xl font-bold">Job database</h1>
      <form className="panel mt-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" role="search">
        <label className="lg:col-span-2"><span className="label">Order number or customer</span><input name="q" className="field" defaultValue={sp.q} placeholder="DH10042, name, email or company" /></label>
        <label><span className="label">Status</span>
          <select name="status" className="field" defaultValue={sp.status ?? ''}>
            <option value="">Any</option>
            {[...PIPELINE, 'cancelled' as const].map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <label><span className="label">Product type</span>
          <select name="product" className="field" defaultValue={sp.product ?? ''}>
            <option value="">Any</option>
            {divisions.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
          </select>
        </label>
        <label><span className="label">From</span><input type="date" name="from" className="field" defaultValue={sp.from} /></label>
        <label><span className="label">To</span><input type="date" name="to" className="field" defaultValue={sp.to} /></label>
        <label><span className="label">Archive</span>
          <select name="archive" className="field" defaultValue={sp.archive ?? ''}>
            <option value="">Active jobs</option><option value="only">Archived only</option><option value="all">Everything</option>
          </select>
        </label>
        <div className="flex items-end gap-2 lg:col-span-5">
          <button className="btn-primary">Search</button>
          <Link href="/admin/jobs" className="btn-quiet">Clear</Link>
        </div>
      </form>
      {error && <p className="mt-4 text-sm text-bad">{error.message}</p>}
      <p className="mt-4 text-sm text-ink-soft">{rows.length} job{rows.length === 1 ? '' : 's'}{rows.length === 200 ? ' (first 200)' : ''}</p>
      <div className="mt-2 overflow-x-auto">
        <table className="table panel">
          <thead><tr><th>Order</th><th>Customer</th><th>Products</th><th>Placed</th><th>Status</th><th>Files</th><th>Total</th></tr></thead>
          <tbody>
            {rows.map((o) => {
              const ready = o.order_items.length > 0 && o.order_items.every((i) => i.files_ready);
              return (
                <tr key={o.id}>
                  <td><Link href={`/admin/jobs/${o.id}`} className="font-medium hover:text-magenta">{o.order_number}</Link>{o.archived && <span className="ml-1 text-xs text-ink-faint">archived</span>}</td>
                  <td>{o.profiles?.company || o.profiles?.full_name || o.profiles?.email}<span className="block text-xs text-ink-faint">{o.profiles?.email}</span></td>
                  <td>{o.order_items.map((i) => `${i.quantity}× ${i.product_name}`).join(', ')}</td>
                  <td>{formatDate(o.created_at)}</td>
                  <td><StatusPill status={o.status} />{o.payment_status === 'unpaid' && <span className="block text-xs text-bad">unpaid</span>}</td>
                  <td>{ready ? <span className="font-medium text-ok">Ready</span> : <span className="text-ink-faint">Locked</span>}</td>
                  <td>{money(o.total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
