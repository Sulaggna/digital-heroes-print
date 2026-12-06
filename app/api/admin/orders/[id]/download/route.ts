import { type NextRequest } from 'next/server';
import JSZip from 'jszip';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const maxDuration = 120;

// Every production file for an order in one zip, in its OrderID directory.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await apiUser('admin');
    const { id } = await params;
    const admin = supabaseAdmin();
    const { data: order } = await admin.from('orders').select('order_number').eq('id', id).single();
    const { data: files } = await admin.from('production_files').select('path,kind').eq('order_id', id).neq('kind', 'bundle_zip');
    if (!order || !files?.length) throw new HttpError(404, 'No production files yet.');
    const zip = new JSZip();
    for (const f of files) {
      const { data } = await admin.storage.from('production').download(f.path);
      if (data) zip.file(f.path, Buffer.from(await data.arrayBuffer()));
    }
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 3 } });
    return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${order.order_number}.zip"` } });
  });
}
