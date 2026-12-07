'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // When set, the account exists but the email address is not verified yet.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (params.get('verify') === 'failed') setError('That verification link has expired or was already used. Sign in, or request a new link below.');
  }, [params]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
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
        // Supabase returns a user with no identities when the email is already registered.
        if (data.user && data.user.identities?.length === 0) throw new Error('An account with this email already exists. Sign in instead.');
        if (!data.session) {
          setPendingEmail(email);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          if (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message)) {
            setPendingEmail(email);
            setError('Verify your email address before signing in. Check your inbox for the link we sent.');
            return;
          }
          throw new Error(error.message === 'Invalid login credentials' ? 'That email and password do not match an account.' : error.message);
        }
      }
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  if (pendingEmail && mode === 'signup') {
    return (
      <div className="space-y-4" role="status">
        <div className="rounded-ctl bg-cyan-tint p-4 text-sm">
          <p className="font-medium">Check your inbox</p>
          <p className="mt-1">We sent a verification link to <span className="font-medium">{pendingEmail}</span>. Open it to activate your account, then you can sign in.</p>
        </div>
        <p className="text-sm text-ink-soft">No email after a minute? Check your spam folder, or send it again.</p>
        <ResendButton email={pendingEmail} onDone={setNotice} onError={setError} />
        {notice && <p className="text-sm text-ok">{notice}</p>}
        {error && <p className="text-sm text-bad" role="alert">{error}</p>}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn-ghost w-full">Go to sign in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {params.get('verified') === '1' && <p className="rounded-ctl bg-ok/10 p-3 text-sm text-ok" role="status">Email verified. Sign in to continue.</p>}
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
      {pendingEmail && mode === 'login' && <ResendButton email={pendingEmail} onDone={setNotice} onError={setError} />}
      {notice && <p className="text-sm text-ok" role="status">{notice}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'One moment…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
      {mode === 'signup' && <p className="text-xs text-ink-faint">We will email you a link to verify your address before your first sign-in.</p>}
      <p className="text-center text-sm text-ink-soft">
        {mode === 'signup' ? <>Already have an account? <Link className="text-magenta" href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></> : <>New here? <Link className="text-magenta" href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></>}
      </p>
    </form>
  );
}

function ResendButton({ email, onDone, onError }: { email: string; onDone: (m: string) => void; onError: (m: string) => void }) {
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  async function resend() {
    setBusy(true);
    const { error } = await supabaseBrowser().auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
    setBusy(false);
    if (error) onError(error.message);
    else {
      onDone(`Verification email sent again to ${email}.`);
      setWait(60);
    }
  }
  return (
    <button type="button" className="btn-ghost w-full" onClick={resend} disabled={busy || wait > 0}>
      {busy ? 'Sending…' : wait > 0 ? `Resend available in ${wait}s` : 'Resend verification email'}
    </button>
  );
}

function safeNext(n: string | null) {
  return n && n.startsWith('/') && !n.startsWith('//') ? n : '/dashboard';
}
