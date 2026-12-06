import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';
import { designDocumentSchema } from '@/lib/design';
import { issueProof } from '@/lib/orders';

export const maxDuration = 60;

// Customer sends revised artwork for a line → next proof version.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await apiUser();
    const parsed = z.object({
      order_item_id: z.string().uuid(),
      document: designDocumentSchema.nullable(),
      upload_path: z.string().nullable().optional(),
      upload_mime: z.string().nullable().optional(),
    }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'The artwork could not be read.');
    const b = parsed.data;
    const admin = supabaseAdmin();
    const { data: item } = await admin.from('order_items').select('id,config,orders!inner(customer_id,status)').eq('id', b.order_item_id).maybeSingle();
    const order = item?.orders as unknown as { customer_id: string; status: string } | undefined;
    if (!item || !order || order.customer_id !== user.id) throw new HttpError(404, 'Order line not found.');
    if (!['proof', 'artwork'].includes(order.status)) throw new HttpError(409, 'This order can no longer be changed.');
    if (b.document && (b.document.width_mm !== item.config.width_mm || b.document.height_mm !== item.config.height_mm)) throw new HttpError(400, 'The artwork must stay at the ordered size.');
    if (b.upload_path && !b.upload_path.startsWith(`${user.id}/`)) throw new HttpError(403, 'Files must be your own uploads.');
    if (b.document) for (const el of b.document.elements) if (el.type === 'image' && !el.src.startsWith(`${user.id}/`)) throw new HttpError(403, 'Images must be your own uploads.');
    if (!b.document && !b.upload_path) throw new HttpError(400, 'Add your artwork first.');
    const proof = await issueProof(item.id, { document: b.document, upload_path: b.document ? null : b.upload_path ?? null, upload_mime: b.document ? null : b.upload_mime ?? null }, user, 'Revised artwork from customer');
    return NextResponse.json({ ok: true, version: proof.version });
  });
}
