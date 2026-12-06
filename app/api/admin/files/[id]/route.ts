import { NextResponse, type NextRequest } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';

// Admin-only download of a single production file via a short-lived signed URL.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await apiUser('admin');
    const { id } = await params;
    const admin = supabaseAdmin();
    const { data: f } = await admin.from('production_files').select('path').eq('id', id).maybeSingle();
    if (!f) throw new HttpError(404, 'File not found.');
    const { data } = await admin.storage.from('production').createSignedUrl(f.path, 120, { download: f.path.split('/').pop() });
    if (!data?.signedUrl) throw new HttpError(404, 'File missing from storage.');
    return NextResponse.redirect(data.signedUrl);
  });
}
