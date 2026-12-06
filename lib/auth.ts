import 'server-only';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { supabaseServer } from './supabase/server';
import type { Role } from './types';

export interface SessionProfile {
  id: string;
  email: string;
  full_name: string | null;
  company: string | null;
  phone: string | null;
  role: Role;
  disabled: boolean;
  created_at: string;
}

export async function getSession(): Promise<SessionProfile | null> {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('id,email,full_name,company,phone,role,disabled,created_at').eq('id', user.id).single();
  if (!data || data.disabled) return null;
  return data as SessionProfile;
}

/** For pages: redirect when the role doesn't match. */
export async function requireRole(role: Role | 'any', next = '/dashboard'): Promise<SessionProfile> {
  const s = await getSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (role === 'admin' && s.role !== 'admin') redirect('/dashboard');
  return s;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** For API routes: throw a 401/403 that `handle` turns into JSON. */
export async function apiUser(role: Role | 'any' = 'any'): Promise<SessionProfile> {
  const s = await getSession();
  if (!s) throw new HttpError(401, 'Sign in to continue.');
  if (role === 'admin' && s.role !== 'admin') throw new HttpError(403, 'Administrators only.');
  return s;
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Something went wrong.' }, { status: 500 });
  }
}
