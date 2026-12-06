import { NextResponse, type NextRequest } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';
import { issueProof } from '@/lib/orders';

export const runtime = 'nodejs';
export const maxDuration = 60;

const TYPES: Record<string, string> = { pdf: 'application/pdf', ai: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' };

// Staff issue the next proof version: either re-issue the current artwork
// (e.g. after fixing it in the designer) or upload corrected artwork.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await apiUser('admin');
    const { id } = await params;
    const form = await req.formData();
    const itemId = String(form.get('order_item_id') ?? '');
    const note = String(form.get('note') ?? '').trim() || 'Revised proof from our studio';
    const file = form.get('file');
    const admin = supabaseAdmin();
    const { data: item } = await admin.from('order_items').select('*, orders!inner(customer_id)').eq('id', itemId).eq('order_id', id).maybeSingle();
    if (!item) throw new HttpError(404, 'Order line not found.');
    if (file instanceof File && file.size > 0) {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const mime = TYPES[ext];
      if (!mime) throw new HttpError(400, 'Upload PDF, AI, SVG, PNG or JPG.');
      if (file.size > 40 * 1024 * 1024) throw new HttpError(400, 'Files can be up to 40 MB.');
      const customerId = (item.orders as { customer_id: string }).customer_id;
      const path = `${customerId}/studio-${crypto.randomUUID()}.${ext}`;
      const { error } = await admin.storage.from('artwork').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: mime });
      if (error) throw new HttpError(500, `Upload failed: ${error.message}`);
      await issueProof(item.id, { document: null, upload_path: path, upload_mime: mime }, actor, note);
    } else {
      await issueProof(item.id, { document: item.document, upload_path: item.upload_path, upload_mime: item.upload_mime }, actor, note);
    }
    return NextResponse.json({ ok: true });
  });
}
