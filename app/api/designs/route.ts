import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { designDocumentSchema, documentIssues, placeholderKeys } from '@/lib/design';
import { validateItem } from '@/lib/pricing';
import { parseCsv } from '@/lib/csv';
import type { Product } from '@/lib/types';

const body = z.object({
  id: z.string().uuid().optional(),
  product_slug: z.string(),
  template_id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(80),
  config: z.object({ width_mm: z.number(), height_mm: z.number(), material: z.string(), finish: z.string(), orientation: z.enum(['landscape', 'portrait']), quantity: z.number().int() }),
  source: z.enum(['designer', 'upload']),
  document: designDocumentSchema.nullable(),
  upload_path: z.string().nullable(),
  upload_mime: z.string().nullable(),
  csv_path: z.string().nullable(),
});

const UPLOAD_MIMES = ['application/pdf', 'image/png', 'image/jpeg', 'image/svg+xml'];

// Create or update a saved design. Everything the client sends is re-checked.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await apiUser();
    const parsed = body.safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'The design could not be read. Refresh and try again.');
    const b = parsed.data;
    const supabase = await supabaseServer();
    const { data: product } = await supabase.from('products').select('*').eq('slug', b.product_slug).eq('active', true).maybeSingle<Product>();
    if (!product) throw new HttpError(400, 'That product is not available.');

    const own = (p: string | null) => !p || p.startsWith(`${user.id}/`);
    if (!own(b.upload_path) || !own(b.csv_path)) throw new HttpError(403, 'Files must be your own uploads.');

    let csvRows: number | null = null;
    if (b.source === 'designer') {
      if (!b.document) throw new HttpError(400, 'Add something to your design first.');
      if (documentIssues(b.document).length) throw new HttpError(400, 'Some artwork is outside the printable area.');
      if (b.document.width_mm !== b.config.width_mm || b.document.height_mm !== b.config.height_mm) throw new HttpError(400, 'The artwork size does not match the chosen size.');
      for (const el of b.document.elements) if (el.type === 'image' && !own(el.src)) throw new HttpError(403, 'Images must be your own uploads.');
      if (b.csv_path) {
        if (!product.supports_csv) throw new HttpError(400, `${product.name} does not support entry lists.`);
        const { data } = await supabaseAdmin().storage.from('artwork').download(b.csv_path);
        if (!data) throw new HttpError(400, 'The entry list could not be read.');
        const report = parseCsv(await data.text(), placeholderKeys(b.document));
        if (report.errors.length) throw new HttpError(400, report.errors[0]);
        csvRows = report.rows.length;
      }
    } else {
      if (!b.upload_path || !b.upload_mime || !UPLOAD_MIMES.includes(b.upload_mime)) throw new HttpError(400, 'Upload PDF, SVG, AI or PNG artwork first.');
    }
    const config = { ...b.config, quantity: csvRows ?? b.config.quantity };
    const errors = validateItem(product.config, config);
    if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0]);

    const row = {
      customer_id: user.id,
      product_id: product.id,
      template_id: b.template_id ?? null,
      name: b.name,
      config,
      document: b.source === 'designer' ? b.document : null,
      source: b.source,
      upload_path: b.source === 'upload' ? b.upload_path : null,
      upload_mime: b.source === 'upload' ? b.upload_mime : null,
      csv_path: b.source === 'designer' ? b.csv_path : null,
      csv_rows: csvRows,
      is_saved: true,
    };
    // RLS restricts both insert and update to the owner.
    const q = b.id ? supabase.from('designs').update(row).eq('id', b.id).select('id').single() : supabase.from('designs').insert(row).select('id').single();
    const { data, error } = await q;
    if (error || !data) throw new HttpError(400, `Could not save the design: ${error?.message ?? 'not found'}`);
    return NextResponse.json({ id: data.id });
  });
}

export async function DELETE(req: NextRequest) {
  return handle(async () => {
    await apiUser();
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new HttpError(400, 'Missing design.');
    const supabase = await supabaseServer();
    const { error } = await supabase.from('designs').update({ is_saved: false }).eq('id', id);
    if (error) throw new HttpError(400, error.message);
    return NextResponse.json({ ok: true });
  });
}
