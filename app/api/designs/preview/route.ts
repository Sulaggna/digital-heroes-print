import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { applyValues, designDocumentSchema } from '@/lib/design';
import { imageUris, renderProofPng } from '@/lib/print/build';
import { loadImages } from '@/lib/print/engine';

export const runtime = 'nodejs';

const body = z.object({ product_slug: z.string(), document: designDocumentSchema, row: z.record(z.string(), z.string()).nullable().optional() });

// Server-rendered proof preview: the same renderer as the print files.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await apiUser();
    const parsed = body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'The design could not be read.');
    const { document, row, product_slug } = parsed.data;
    for (const el of document.elements) if (el.type === 'image' && !el.src.startsWith(`${user.id}/`)) throw new HttpError(403, 'Images must be your own uploads.');
    const supabase = await supabaseServer();
    const { data: product } = await supabase.from('products').select('print_spec').eq('slug', product_slug).single();
    const doc = row ? applyValues(document, row) : document;
    const images = imageUris(await loadImages(supabaseAdmin(), doc));
    const png = renderProofPng(doc, images, 0, product?.print_spec?.corner_radius_mm ?? 0, 1200);
    return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
  });
}
