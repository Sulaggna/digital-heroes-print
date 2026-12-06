import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { signedUrl } from '@/lib/storage';
import { money, formatDate } from '@/lib/money';
import { thumbSvg } from '@/lib/thumb';
import { PipelineTracker, StatusPill } from '@/components/PipelineTracker';
import { ProofDecision } from '@/components/ProofDecision';
import { ActionButton } from '@/components/ActionButton';
import { Thumb } from '@/components/Thumb';
import type { Order, OrderItem, Proof } from '@/lib/types';

export const metadata = { title: 'Order' };

const PROOF_STATE: Record<Proof['status'], string> = { pending: 'Waiting for you', approved: 'Approved', changes_requested: 'Changes requested', superseded: 'Replaced' };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string }> }) {
  const { id } = await params;
  const { paid } = await searchParams;
  const user = await requireRole('any', `/dashboard/orders/${id}`);
  const supabase = await supabaseServer();
  const { data: order } = await supabase.from('orders').select('*').eq('id', id).maybeSingle<Order>();
  // RLS already hides other customers' orders; admins viewing here see the customer view.
  if (!order || (order.customer_id !== user.id && user.role !== 'admin')) notFound();
  const [{ data: items }, { data: proofs }, { data: events }] = await Promise.all([
    supabase.from('order_items').select('*').eq('order_id', id).order('line_no'),
    supabase.from('proofs').select('*').eq('order_id', id).order('version', { ascending: false }),
    supabase.from('proof_events').select('*, proofs(version, order_item_id)').eq('order_id', id).order('created_at', { ascending: false }),
  ]);
  const lines = await Promise.all(((items ?? []) as OrderItem[]).map(async (item) => {
    const versions = ((proofs ?? []) as Proof[]).filter((p) => p.order_item_id === item.id);
    const current = versions[0] ?? null;
    return {
      item, versions, current,
      previewUrl: current ? await signedUrl('proofs', current.preview_path) : null,
      artworkUrl: current?.upload_path ? await signedUrl('artwork', current.upload_path) : item.upload_path ? await signedUrl('artwork', item.upload_path) : null,
      svg: !current?.preview_path ? await thumbSvg(item.document) : null,
    };
  }));
  const allApproved = lines.every((l) => l.current?.status === 'approved');

  return (
    <div className="space-y-8">
      {paid && order.payment_status === 'paid' && <p className="rounded-ctl bg-ok/10 p-3 text-sm text-ok" role="status">Payment received. Your proof is below.</p>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-ink-soft">Placed {formatDate(order.created_at, true)}{order.reorder_of ? ', reorder' : ''}</p>
          <h1 className="text-3xl font-bold">Order {order.order_number}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={order.status} />
          <a className="btn-ghost" href={`/api/orders/${order.id}/invoice`} target="_blank" rel="noreferrer">{order.payment_status === 'paid' ? 'Download invoice' : 'Download quote'}</a>
          {allApproved && order.customer_id === user.id && <ActionButton url={`/api/orders/${order.id}/reorder`} busyText="Preparing…">Reorder</ActionButton>}
        </div>
      </div>
      <PipelineTracker status={order.status} />

      {order.payment_status === 'unpaid' && order.status !== 'cancelled' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-tile bg-yellow-tint p-4">
          <p className="text-sm">This order is not paid yet. We start on the proof as soon as it is.</p>
          <ActionButton url={`/api/orders/${order.id}/pay`} busyText="Opening payment…">Pay {money(order.total)}</ActionButton>
        </div>
      )}

      {lines.map(({ item, versions, current, previewUrl, artworkUrl, svg }) => (
        <section key={item.id} className="panel p-5" aria-label={`Line ${item.line_no}`}>
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Line {item.line_no}: {item.product_name}</h2>
              <p className="text-sm text-ink-soft">{item.config.width_mm} × {item.config.height_mm} mm, {item.config.material}, {item.config.finish}, {item.quantity.toLocaleString('en-IN')} pieces{item.csv_rows ? ` from a ${item.csv_rows}-row entry list` : ''}</p>
            </div>
            <div className="text-right text-sm">
              <p className="font-medium">{money(item.line_total)}</p>
              <p className="text-ink-soft">{money(item.unit_price)} each{Number(item.discount_pct) ? `, ${Number(item.discount_pct)}% off` : ''}</p>
            </div>
          </div>

          <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_260px]">
            <div>
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl} alt={`Proof v${current!.version} for line ${item.line_no}`} className="w-full rounded-ctl border border-plate-line" />
              ) : current?.upload_path && artworkUrl ? (
                <div className="rounded-ctl border border-plate-line p-4 text-sm">
                  <p>Your proof is your uploaded file, placed at {item.config.width_mm} × {item.config.height_mm} mm with bleed.</p>
                  <a href={artworkUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-medium text-magenta">Open proof file</a>
                </div>
              ) : (
                <Thumb svg={svg} label="Your artwork" className="h-64 w-full" />
              )}
              {item.csv_rows ? <p className="mt-2 text-xs text-ink-soft">The proof shows row 1 of your entry list. Every row uses the same layout and fitting rules.</p> : null}
              {current?.status === 'pending' && order.customer_id === user.id && (
                <div className="mt-4"><ProofDecision proofId={current.id} version={current.version} reviseHref={`/design/${item.product_slug}?revise=${item.id}`} /></div>
              )}
              {current?.status === 'changes_requested' && (
                <div className="mt-4 rounded-ctl bg-yellow-tint p-4 text-sm">
                  <p>You asked for changes to v{current.version}: &ldquo;{current.decision_note}&rdquo;. Our team will send v{current.version + 1}, or you can update the artwork yourself.</p>
                  <Link href={`/design/${item.product_slug}?revise=${item.id}`} className="btn-ghost mt-3">Edit the artwork myself</Link>
                </div>
              )}
              {current?.status === 'approved' && <p className="mt-3 text-sm text-ok">You approved v{current.version} on {formatDate(current.decided_at, true)}. It is with production.</p>}
            </div>
            <div>
              <h3 className="text-sm font-medium text-ink-soft">Proof versions</h3>
              {versions.length ? (
                <ol className="mt-2 space-y-2 text-sm">
                  {versions.map((p) => (
                    <li key={p.id} className="rounded-ctl border border-plate-line p-2">
                      <p className="font-medium">v{p.version}: {PROOF_STATE[p.status]}</p>
                      <p className="text-xs text-ink-soft">Issued {formatDate(p.created_at, true)}</p>
                      {p.decided_at && <p className="text-xs text-ink-soft">Decided {formatDate(p.decided_at, true)}</p>}
                      {p.decision_note && <p className="mt-1 text-xs">&ldquo;{p.decision_note}&rdquo;</p>}
                    </li>
                  ))}
                </ol>
              ) : <p className="mt-2 text-sm text-ink-soft">{order.payment_status === 'paid' ? 'Being prepared.' : 'Issued after payment.'}</p>}
            </div>
          </div>
        </section>
      ))}

      {(events?.length ?? 0) > 0 && (
        <section>
          <h2 className="text-lg font-bold">Approval log</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {(events as { id: string; action: string; note: string | null; actor_role: string | null; created_at: string; proofs: { version: number } }[]).map((e) => (
              <li key={e.id} className="flex flex-wrap gap-x-2"><span className="text-ink-soft">{formatDate(e.created_at, true)}</span><span>v{e.proofs.version} {e.action.replace('_', ' ')}</span><span className="text-ink-faint">by {e.actor_role ?? 'system'}</span>{e.note && <span className="text-ink-soft">({e.note})</span>}</li>
            ))}
          </ul>
        </section>
      )}

      <div className="panel max-w-sm p-4 text-sm">
        <div className="flex justify-between"><span className="text-ink-soft">Excluding {order.tax_label}</span><span>{money(order.subtotal_ex_tax)}</span></div>
        <div className="flex justify-between"><span className="text-ink-soft">{order.tax_label} {Number(order.tax_rate)}%</span><span>{money(order.tax_total)}</span></div>
        <div className="mt-1 flex justify-between border-t border-plate-line pt-1 font-medium"><span>Total</span><span>{money(order.total)}</span></div>
      </div>
    </div>
  );
}
