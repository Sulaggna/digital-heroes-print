import { notFound } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { signedUrl } from '@/lib/storage';
import { money, formatDate } from '@/lib/money';
import { thumbSvg } from '@/lib/thumb';
import { PIPELINE, STATUS_LABEL, transitionBlocker } from '@/lib/pipeline';
import { PipelineTracker, StatusPill } from '@/components/PipelineTracker';
import { Thumb } from '@/components/Thumb';
import { ActionButton } from '@/components/ActionButton';
import { GenerateFiles, IssueProof, MoveStage } from '@/components/admin/JobActions';
import type { Order, OrderItem, OrderStatus, Proof } from '@/lib/types';

export const metadata = { title: 'Job' };

const KIND_LABEL: Record<string, string> = { print_pdf: 'Print PDF', print_png: 'Print PNG', row_pdf: 'Row PDF', row_png: 'Row PNG', merged_pdf: 'Merged PDF (all rows)', bundle_zip: 'Line bundle (zip)' };

export default async function Job({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer(); // admin session: RLS grants full read
  const { data: order } = await supabase.from('orders').select('*, profiles(email,full_name,company,phone)').eq('id', id).maybeSingle<Order & { profiles: { email: string; full_name: string | null; company: string | null; phone: string | null } }>();
  if (!order) notFound();
  const [{ data: items }, { data: proofs }, { data: files }, { data: events }, { data: proofEvents }, { data: emails }] = await Promise.all([
    supabase.from('order_items').select('*').eq('order_id', id).order('line_no'),
    supabase.from('proofs').select('*').eq('order_id', id).order('version', { ascending: false }),
    supabase.from('production_files').select('*').eq('order_id', id).order('kind').order('row_index'),
    supabase.from('order_events').select('*, profiles(email)').eq('order_id', id).order('created_at', { ascending: false }),
    supabase.from('proof_events').select('*, proofs(version,order_item_id), profiles(email)').eq('order_id', id).order('created_at', { ascending: false }),
    supabase.from('email_log').select('*').eq('order_id', id).order('created_at', { ascending: false }).limit(20),
  ]);
  const its = (items ?? []) as OrderItem[];
  const prs = (proofs ?? []) as Proof[];
  const approvedFor = (itemId: string) => prs.find((p) => p.order_item_id === itemId && p.status === 'approved');
  const ctx = { paid: order.payment_status === 'paid', allApproved: its.every((i) => approvedFor(i.id)), filesReady: its.every((i) => i.files_ready) };
  const blockers = Object.fromEntries([...PIPELINE, 'cancelled' as OrderStatus].map((s) => [s, s === order.status ? null : transitionBlocker(order.status, s, ctx)]));
  const generateBlocker = !ctx.paid ? 'Unpaid orders have no print files.' : !ctx.allApproved ? 'Locked until every line has an approved proof.' : null;

  const lines = await Promise.all(its.map(async (item) => {
    const versions = prs.filter((p) => p.order_item_id === item.id);
    const current = versions[0];
    return {
      item, versions, current,
      preview: current ? await signedUrl('proofs', current.preview_path) : null,
      source: current?.upload_path ? await signedUrl('artwork', current.upload_path, 600, true) : item.upload_path ? await signedUrl('artwork', item.upload_path, 600, true) : null,
      csv: item.csv_path ? await signedUrl('artwork', item.csv_path, 600, true) : null,
      svg: current?.preview_path ? null : await thumbSvg(item.document),
      files: (files ?? []).filter((f) => f.order_item_id === item.id),
    };
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-ink-soft">{formatDate(order.created_at, true)}{order.reorder_of ? ', reorder' : ''}{order.archived ? ', archived' : ''}</p>
          <h1 className="text-3xl font-bold">{order.order_number}</h1>
          <p className="mt-1 text-sm">{order.profiles.full_name} {order.profiles.company ? `(${order.profiles.company})` : ''}, {order.profiles.email}{order.profiles.phone ? `, ${order.profiles.phone}` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={order.status} />
          <span className={`rounded-ctl px-2 py-0.5 text-xs font-medium ${ctx.paid ? 'bg-ok/10 text-ok' : 'bg-bad/10 text-bad'}`}>{ctx.paid ? `Paid ${formatDate(order.paid_at)}${order.gateway === 'razorpay' ? ` via Razorpay ${order.gateway_payment_id ?? ''}` : order.payment_ref === 'test' ? ' (simulated)' : ''}` : 'Unpaid'}</span>
          <span className={`rounded-ctl px-2 py-0.5 text-xs font-medium ${ctx.filesReady && ctx.allApproved ? 'bg-ok/10 text-ok' : 'bg-plate text-ink-soft'}`}>{ctx.filesReady && ctx.allApproved ? 'Ready for production' : 'Files locked'}</span>
        </div>
      </div>
      <PipelineTracker status={order.status} />
      {order.customer_note && <p className="rounded-ctl bg-yellow-tint p-3 text-sm"><span className="font-medium">Customer note:</span> {order.customer_note}</p>}

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          {lines.map(({ item, versions, current, preview, source, csv, svg, files: lf }) => (
            <section key={item.id} className="panel p-5">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">Line {item.line_no}: {item.product_name}</h2>
                  <p className="text-sm text-ink-soft">{item.config.width_mm} × {item.config.height_mm} mm, {item.config.material}, {item.config.finish}, {item.config.orientation}</p>
                  <p className="text-sm text-ink-soft">{item.quantity.toLocaleString('en-IN')} pcs at {money(item.unit_price)}{Number(item.discount_pct) ? ` (${Number(item.discount_pct)}% off)` : ''}{item.setup_fee ? ` + setup ${money(item.setup_fee)}` : ''} = {money(item.line_total)}</p>
                </div>
                <div className="text-right text-sm">
                  <p>{item.source === 'upload' ? 'Uploaded artwork' : 'Designed online'}</p>
                  {item.csv_rows ? <p>Entry list: {item.csv_rows} rows {csv && <a href={csv} className="text-magenta">CSV</a>}</p> : null}
                  {source && <a href={source} className="text-magenta">Original artwork</a>}
                </div>
              </div>
              <div className="mt-4 grid gap-5 md:grid-cols-[1fr_220px]">
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt={`Proof v${current?.version}`} className="w-full rounded-ctl border border-plate-line" />
                ) : <Thumb svg={svg} label="Artwork" className="h-56 w-full" />}
                <div>
                  <h3 className="text-sm font-medium text-ink-soft">Proofs</h3>
                  <ol className="mt-1 space-y-1 text-sm">
                    {versions.map((p) => (
                      <li key={p.id}>v{p.version}: <span className={p.status === 'approved' ? 'text-ok' : p.status === 'pending' ? 'text-magenta' : ''}>{p.status.replace('_', ' ')}</span>
                        {p.decision_note && <span className="block text-xs text-ink-soft">&ldquo;{p.decision_note}&rdquo;</span>}
                      </li>
                    ))}
                    {!versions.length && <li className="text-ink-faint">None yet</li>}
                  </ol>
                  {ctx.paid && !['production', 'completed', 'cancelled'].includes(order.status) && <div className="mt-3"><IssueProof orderId={order.id} itemId={item.id} lineNo={item.line_no} /></div>}
                </div>
              </div>
              <div className="mt-5">
                <h3 className="text-sm font-medium text-ink-soft">Production files</h3>
                {lf.length ? (
                  <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto text-sm">
                    {lf.map((f) => (
                      <li key={f.id} className="flex justify-between gap-3">
                        <a href={`/api/admin/files/${f.id}`} className="truncate text-magenta hover:text-magenta-dark">{f.path.split('/').pop()}</a>
                        <span className="shrink-0 text-xs text-ink-faint">{KIND_LABEL[f.kind] ?? f.kind}, {Math.max(1, Math.round((f.bytes ?? 0) / 1024))} KB</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-1 text-sm text-ink-faint">{approvedFor(item.id) ? 'Not generated yet.' : 'Locked until the proof is approved.'}</p>}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-5">
          <div className="panel space-y-4 p-4">
            <MoveStage orderId={order.id} status={order.status} blockers={blockers} />
            <GenerateFiles orderId={order.id} disabledReason={generateBlocker} />
            {(files?.length ?? 0) > 0 && <a href={`/api/admin/orders/${order.id}/download`} className="btn-primary w-full">Download all files (zip)</a>}
            <a href={`/api/orders/${order.id}/invoice`} target="_blank" rel="noreferrer" className="btn-quiet w-full">Invoice PDF</a>
            <ActionButton url={`/api/admin/orders/${order.id}/archive`} body={{ archived: !order.archived }} className="btn-quiet w-full">{order.archived ? 'Restore from archive' : 'Move to archive'}</ActionButton>
          </div>
          <div className="panel p-4 text-sm">
            <h3 className="font-medium">Totals</h3>
            <p className="mt-1 flex justify-between"><span className="text-ink-soft">Ex {order.tax_label}</span><span>{money(order.subtotal_ex_tax)}</span></p>
            <p className="flex justify-between"><span className="text-ink-soft">{order.tax_label}</span><span>{money(order.tax_total)}</span></p>
            <p className="flex justify-between font-medium"><span>Total</span><span>{money(order.total)}</span></p>
          </div>
          <div className="panel p-4">
            <h3 className="text-sm font-medium">History</h3>
            <ul className="mt-2 space-y-2 text-xs">
              {[...(events ?? []).map((e) => ({ at: e.created_at, text: `${e.from_status ? STATUS_LABEL[e.from_status as OrderStatus] + ' → ' : ''}${STATUS_LABEL[e.to_status as OrderStatus]}${e.note ? `: ${e.note}` : ''}`, who: (e.profiles as { email: string } | null)?.email ?? 'system' })),
                 ...(proofEvents ?? []).map((e) => ({ at: e.created_at, text: `Proof v${(e.proofs as { version: number }).version} ${e.action.replace('_', ' ')}${e.note ? `: ${e.note}` : ''}`, who: (e.profiles as { email: string } | null)?.email ?? 'system' }))]
                .sort((a, b) => b.at.localeCompare(a.at))
                .map((e, i) => <li key={i}><span className="text-ink-faint">{formatDate(e.at, true)}</span><br />{e.text} <span className="text-ink-faint">({e.who})</span></li>)}
            </ul>
          </div>
          {(emails?.length ?? 0) > 0 && (
            <div className="panel p-4">
              <h3 className="text-sm font-medium">Emails</h3>
              <ul className="mt-2 space-y-1 text-xs">
                {emails!.map((m) => <li key={m.id}>{formatDate(m.created_at, true)}: {m.subject} <span className="text-ink-faint">({m.status})</span></li>)}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
