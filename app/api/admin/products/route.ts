import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';

// New product = copy of an existing one (config, pricing, spec, templates) under a new slug.
// New divisions need no code: products and templates are data.
export async function POST(req: NextRequest) {
  return handle(async () => {
    await apiUser('admin');
    const parsed = z.object({ copy_from: z.string().uuid(), name: z.string().trim().min(2).max(80), slug: z.string().regex(/^[a-z0-9-]{3,60}$/), division_id: z.string().uuid() }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Give the product a name and a slug of lowercase letters, numbers and dashes.');
    const admin = supabaseAdmin();
    const { data: src } = await admin.from('products').select('*').eq('id', parsed.data.copy_from).single();
    if (!src) throw new HttpError(404, 'Source product not found.');
    const { data: created, error } = await admin.from('products').insert({
      division_id: parsed.data.division_id, slug: parsed.data.slug, name: parsed.data.name, summary: src.summary, description: src.description,
      config: src.config, pricing: src.pricing, print_spec: src.print_spec, supports_csv: src.supports_csv, active: false, sort: src.sort + 1,
    }).select('id').single();
    if (error || !created) throw new HttpError(400, error?.message ?? 'Could not create product.');
    const { data: templates } = await admin.from('templates').select('slug,name,background,elements,is_default,sort').eq('product_id', src.id);
    if (templates?.length) await admin.from('templates').insert(templates.map((t) => ({ ...t, product_id: created.id })));
    return NextResponse.json({ id: created.id });
  });
}
