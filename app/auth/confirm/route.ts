import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabaseServer } from '@/lib/supabase/server';

// Verification link from the sign-up email:
//   /auth/confirm?token_hash=…&type=email&next=/dashboard
// Uses token_hash (not a PKCE code) so the link works on any device or browser.
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const tokenHash = url.searchParams.get('token_hash');
  const type = (url.searchParams.get('type') ?? 'email') as EmailOtpType;
  const nextParam = url.searchParams.get('next') ?? '/dashboard';
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/dashboard';

  if (tokenHash) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      const dest = new URL(next, req.url);
      dest.searchParams.set('verified', '1');
      return NextResponse.redirect(dest);
    }
  }
  return NextResponse.redirect(new URL('/login?verify=failed', req.url));
}
