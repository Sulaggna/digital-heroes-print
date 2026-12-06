'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function PatchButton({ id, body, label, confirm: confirmText }: { id: string; body: unknown; label: string; confirm?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true); setError(null);
    const r = await fetch(`/api/admin/users/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) setError(j.error ?? 'Failed'); else router.refresh();
  }
  return <><button className="text-sm text-magenta hover:text-magenta-dark disabled:opacity-50" onClick={go} disabled={busy}>{busy ? '…' : label}</button>{error && <span className="block text-xs text-bad">{error}</span>}</>;
}
