import { supabaseServer } from '@/lib/supabase/server';
import { getDivisions } from '@/lib/catalog';
import { PIPELINE, STATUS_LABEL } from '@/lib/pipeline';
import { money, formatDate } from '@/lib/money';

export const metadata = { title: 'Reports' };

export default async function Reports({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = Math.min(365, Math.max(7, Number((await searchParams).days) || 30));
  const supabase = await supabaseServer();
  const since = new Date(Date.now() - days * 86400000);
  const [{ data: orders }, { data: throughput }, { data: emails }, divisions] = await Promise.all([
    supabase.from('orders').select('id,status,payment_status,total,tax_total,paid_at,created_at').neq('status', 'cancelled'),
    supabase.from('report_division_throughput').select('*'),
    supabase.from('email_log').select('*').order('created_at', { ascending: false }).limit(15),
    getDivisions(),
  ]);
  const all = orders ?? [];
  const paid = all.filter((o) => o.payment_status === 'paid');
  const recent = paid.filter((o) => o.paid_at && new Date(o.paid_at) >= since);
  const revenue = paid.reduce((a, o) => a + o.total, 0);
  const recentRevenue = recent.reduce((a, o) => a + o.total, 0);

  // Daily revenue for the period (IST days).
  const byDay = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) byDay.set(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10), 0);
  for (const o of recent) { const k = o.paid_at!.slice(0, 10); if (byDay.has(k)) byDay.set(k, byDay.get(k)! + o.total); }
  const peak = Math.max(1, ...byDay.values());
  const tp = (throughput ?? []) as { division_slug: string; orders: number; units: number; revenue: number }[];
  const tpMax = Math.max(1, ...tp.map((t) => Number(t.revenue)));

  const kpis = [
    { label: 'Paid orders, all time', value: paid.length.toLocaleString('en-IN') },
    { label: 'Revenue, all time', value: money(revenue) },
    { label: `Revenue, last ${days} days`, value: money(recentRevenue) },
    { label: 'Average order', value: money(paid.length ? Math.round(revenue / paid.length) : 0) },
  ];
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + '01';

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold">Reports</h1>
        <nav className="flex gap-1 text-sm" aria-label="Period">
          {[7, 30, 90, 365].map((d) => <a key={d} href={`?days=${d}`} className={`rounded-ctl px-3 py-1.5 ${d === days ? 'bg-ink text-white' : 'bg-paper'}`}>{d === 365 ? '1 year' : `${d} days`}</a>)}
        </nav>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => <div key={k.label} className="panel p-4"><dt className="text-sm text-ink-soft">{k.label}</dt><dd className="mt-1 font-head text-2xl font-bold">{k.value}</dd></div>)}
      </dl>

      <section className="panel p-5" aria-labelledby="rev">
        <h2 id="rev" className="font-bold">Paid revenue per day</h2>
        <div className="mt-4 flex h-40 items-end gap-[2px]" role="img" aria-label={`Daily revenue over ${days} days, peak ${money(peak)}`}>
          {[...byDay.entries()].map(([d, v]) => (
            <div key={d} className="group relative flex-1">
              <div className={`w-full rounded-t-[2px] ${v ? 'bg-magenta' : 'bg-plate'}`} style={{ height: `${Math.max(2, (v / peak) * 150)}px` }} />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-ctl bg-ink px-2 py-1 text-xs text-white group-hover:block">{formatDate(d)}: {money(v)}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 flex justify-between text-xs text-ink-faint"><span>{formatDate([...byDay.keys()][0])}</span><span>Peak {money(peak === 1 ? 0 : peak)}</span><span>{formatDate(today)}</span></p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5" aria-labelledby="tp">
          <h2 id="tp" className="font-bold">Product-family throughput (paid)</h2>
          <table className="table mt-3">
            <thead><tr><th>Range</th><th>Orders</th><th>Units</th><th>Revenue</th></tr></thead>
            <tbody>
              {divisions.map((d) => {
                const t = tp.find((x) => x.division_slug === d.slug);
                return (
                  <tr key={d.slug}>
                    <td>{d.name}<div className="mt-1 h-1.5 rounded-full bg-plate"><div className="h-1.5 rounded-full bg-ink" style={{ width: `${(Number(t?.revenue ?? 0) / tpMax) * 100}%` }} /></div></td>
                    <td>{t?.orders ?? 0}</td><td>{Number(t?.units ?? 0).toLocaleString('en-IN')}</td><td>{money(Number(t?.revenue ?? 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <section className="panel p-5" aria-labelledby="st">
          <h2 id="st" className="font-bold">Orders by stage</h2>
          <table className="table mt-3">
            <tbody>
              {PIPELINE.map((s) => <tr key={s}><td>{STATUS_LABEL[s]}</td><td className="text-right">{all.filter((o) => o.status === s).length}</td></tr>)}
            </tbody>
          </table>
        </section>
      </div>

      <section className="panel p-5" aria-labelledby="xero">
        <h2 id="xero" className="font-bold">Export to accounting</h2>
        <p className="mt-1 text-sm text-ink-soft">Paid orders as a Xero sales-invoice import file. Amounts are tax-inclusive, one row per order line.</p>
        <form action="/api/admin/export/xero" className="mt-4 flex flex-wrap items-end gap-3">
          <label><span className="label">From</span><input type="date" name="from" className="field" defaultValue={monthStart} /></label>
          <label><span className="label">To</span><input type="date" name="to" className="field" defaultValue={today} /></label>
          <button className="btn-primary">Download CSV</button>
        </form>
      </section>

      <section className="panel p-5" aria-labelledby="mail">
        <h2 id="mail" className="font-bold">Recent emails</h2>
        <p className="mt-1 text-sm text-ink-soft">Status &ldquo;logged&rdquo; means no email provider is configured, so the message was recorded but not sent.</p>
        <table className="table mt-3">
          <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Status</th></tr></thead>
          <tbody>{(emails ?? []).map((m) => <tr key={m.id}><td>{formatDate(m.created_at, true)}</td><td>{m.to_email}</td><td>{m.subject}</td><td>{m.status}</td></tr>)}</tbody>
        </table>
      </section>
    </div>
  );
}
