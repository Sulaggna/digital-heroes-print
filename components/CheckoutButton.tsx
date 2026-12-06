'use client';
import { useState } from 'react';

export function CheckoutButton({ disabled }: { disabled?: boolean }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    try {
      const r = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: note || undefined }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'Checkout failed.');
      window.location.assign(j.url);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <div className="mt-4 space-y-3">
      <label className="block"><span className="label">Note for the press room (optional)</span>
        <textarea className="field" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Delivery deadline, colour references…" />
      </label>
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      <button className="btn-primary w-full py-3 text-base" onClick={go} disabled={busy || disabled}>{busy ? 'Starting checkout…' : 'Go to payment'}</button>
    </div>
  );
}
