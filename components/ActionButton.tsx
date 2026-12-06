'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** POST/DELETE to an API route, then refresh or follow the returned url. */
export function ActionButton({ url, method = 'POST', body, children, className = 'btn-primary', confirmText, busyText = 'Working…', redirectTo }: {
  url: string; method?: 'POST' | 'DELETE'; body?: unknown; children: React.ReactNode; className?: string; confirmText?: string; busyText?: string; redirectTo?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true); setError(null);
    try {
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? 'Something went wrong.');
      if (j.url) { window.location.assign(j.url); return; }
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" className={className} onClick={go} disabled={busy}>{busy ? busyText : children}</button>
      {error && <span className="max-w-xs text-sm text-bad" role="alert">{error}</span>}
    </span>
  );
}
