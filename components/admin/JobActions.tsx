'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PIPELINE, STATUS_LABEL } from '@/lib/pipeline';
import type { OrderStatus } from '@/lib/types';

async function post(url: string, body?: unknown, form?: FormData) {
  const r = await fetch(url, form ? { method: 'POST', body: form } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? 'Something went wrong.');
  return j;
}

export function MoveStage({ orderId, status, blockers }: { orderId: string; status: OrderStatus; blockers: Partial<Record<OrderStatus, string | null>> }) {
  const router = useRouter();
  const [to, setTo] = useState<OrderStatus | ''>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const options: OrderStatus[] = [...PIPELINE, 'cancelled'];
  async function go() {
    if (!to) return;
    setBusy(true); setMsg(null);
    try { await post(`/api/admin/orders/${orderId}/status`, { to, note: note || undefined }); setTo(''); setNote(''); router.refresh(); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-2">
      <label className="block"><span className="label">Move to stage</span>
        <select className="field" value={to} onChange={(e) => setTo(e.target.value as OrderStatus)}>
          <option value="">Choose…</option>
          {options.filter((s) => s !== status).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}{blockers[s] ? ' (blocked)' : ''}</option>)}
        </select>
      </label>
      {to && blockers[to] && <p className="text-sm text-bad">{blockers[to]}</p>}
      <input className="field" placeholder="Note for the customer (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      <button className="btn-primary w-full" disabled={!to || Boolean(blockers[to as OrderStatus]) || busy} onClick={go}>{busy ? 'Updating…' : to ? `Move to ${STATUS_LABEL[to]}` : 'Move'}</button>
      {msg && <p className="text-sm text-bad" role="alert">{msg}</p>}
    </div>
  );
}

export function GenerateFiles({ orderId, disabledReason }: { orderId: string; disabledReason: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function go() {
    setBusy(true); setMsg(null);
    try {
      const j = await post(`/api/admin/orders/${orderId}/generate`);
      setMsg(`Generated ${j.count} files.${j.warnings?.length ? ' ' + j.warnings.join(' ') : ''}`);
      router.refresh();
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div>
      <button className="btn-ghost w-full" onClick={go} disabled={busy || Boolean(disabledReason)}>{busy ? 'Rendering print files…' : 'Regenerate print files'}</button>
      {disabledReason && <p className="mt-1 text-xs text-ink-faint">{disabledReason}</p>}
      {msg && <p className="mt-1 text-sm" role="status">{msg}</p>}
    </div>
  );
}

export function IssueProof({ orderId, itemId, lineNo }: { orderId: string; itemId: string; lineNo: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const form = new FormData(e.currentTarget);
    form.set('order_item_id', itemId);
    try { await post(`/api/admin/orders/${orderId}/proof`, undefined, form); setOpen(false); router.refresh(); }
    catch (err) { setMsg((err as Error).message); } finally { setBusy(false); }
  }
  if (!open) return <button className="btn-ghost py-1.5" onClick={() => setOpen(true)}>Issue new proof for line {lineNo}</button>;
  return (
    <form onSubmit={submit} className="space-y-2 rounded-ctl bg-plate-light p-3">
      <label className="block"><span className="label">Corrected artwork (optional)</span><input type="file" name="file" accept=".pdf,.ai,.svg,.png,.jpg,.jpeg" className="text-sm" /></label>
      <p className="text-xs text-ink-faint">Leave empty to re-issue the current artwork as a new version.</p>
      <input name="note" className="field" placeholder="What changed, for the customer" maxLength={500} />
      <div className="flex gap-2">
        <button className="btn-primary py-1.5" disabled={busy}>{busy ? 'Issuing…' : 'Issue proof'}</button>
        <button type="button" className="btn-quiet py-1.5" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {msg && <p className="text-sm text-bad" role="alert">{msg}</p>}
    </form>
  );
}
