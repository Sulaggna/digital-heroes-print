'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email')).trim();
    const password = String(f.get('password'));
    const supabase = supabaseBrowser();
    try {
      if (mode === 'signup') {
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: String(f.get('full_name') ?? '').trim() }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
        });
        if (error) throw error;
        if (!data.session) {
          setInfo(`We sent a confirmation link to ${email}. Open it to finish creating your account.`);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message === 'Invalid login credentials' ? 'That email and password do not match an account.' : error.message);
      }
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  if (info) return <p className="rounded-ctl bg-cyan-tint p-4 text-sm" role="status">{info}</p>;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {mode === 'signup' && (
        <label className="block">
          <span className="label">Your name</span>
          <input name="full_name" className="field" autoComplete="name" required />
        </label>
      )}
      <label className="block">
        <span className="label">Email</span>
        <input name="email" type="email" className="field" autoComplete="email" required />
      </label>
      <label className="block">
        <span className="label">Password</span>
        <input name="password" type="password" className="field" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required />
      </label>
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'One moment…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
      <p className="text-center text-sm text-ink-soft">
        {mode === 'signup' ? <>Already have an account? <Link className="text-magenta" href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></> : <>New here? <Link className="text-magenta" href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></>}
      </p>
    </form>
  );
}

function safeNext(n: string | null) {
  return n && n.startsWith('/') && !n.startsWith('//') ? n : '/dashboard';
}
