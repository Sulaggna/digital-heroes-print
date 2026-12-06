'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export function ProofDecision({ proofId, version, reviseHref }: { proofId: string; version: number; reviseHref: string }) {
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [changes, setChanges] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'approved' | 'changes_requested') {
    setBusy(decision === 'approved' ? 'Approving and preparing print files…' : 'Sending…'); setError(null);
    try {
      const r = await fetch(`/api/proofs/${proofId}/decide`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, note: note || null }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? 'Something went wrong.');
      router.refresh();
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  return (
    <div className="space-y-3 rounded-ctl bg-magenta-tint/50 p-4">
      <p className="font-medium">Proof v{version} needs your decision</p>
      {!changes ? (
        <>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 accent-magenta" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            I have checked spelling, numbers, layout and colours. Print exactly this.
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!checked || Boolean(busy)} onClick={() => decide('approved')}>{busy ?? `Approve v${version} for print`}</button>
            <button className="btn-ghost" disabled={Boolean(busy)} onClick={() => setChanges(true)}>Request changes</button>
            <Link className="btn-quiet" href={reviseHref}>Edit the artwork myself</Link>
          </div>
        </>
      ) : (
        <>
          <label className="block"><span className="label">What should we change?</span>
            <textarea className="field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="e.g. Make the event name bigger and use blue instead of pink" autoFocus />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!note.trim() || Boolean(busy)} onClick={() => decide('changes_requested')}>{busy ?? 'Send change request'}</button>
            <button className="btn-quiet" onClick={() => setChanges(false)}>Back</button>
          </div>
        </>
      )}
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
    </div>
  );
}
