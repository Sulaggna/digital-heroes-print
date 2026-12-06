import 'server-only';
import { supabaseAdmin } from './supabase/server';

/** Short-lived signed URL. Callers must check ownership/role first. */
export async function signedUrl(bucket: 'artwork' | 'proofs' | 'production', path: string | null, seconds = 600, download?: string | boolean) {
  if (!path) return null;
  const { data } = await supabaseAdmin().storage.from(bucket).createSignedUrl(path, seconds, download ? { download } : undefined);
  return data?.signedUrl ?? null;
}
