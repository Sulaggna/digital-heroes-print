import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';

// Replace the tier list for one product (or the global list when product_id is null).
export async function PUT(req: NextRequest) {
  return handle(async () => {
    await apiUser('admin');
    const parsed = z.object({
      product_id: z.string().uuid().nullable(),
      tiers: z.array(z.object({ min_qty: z.number().int().min(2), discount_pct: z.number().gt(0).lt(90) })).max(10),
    }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Each tier needs a quantity of 2 or more and a discount between 0 and 90%.');
    const { product_id, tiers } = parsed.data;
    if (new Set(tiers.map((t) => t.min_qty)).size !== tiers.length) throw new HttpError(400, 'Two tiers have the same quantity.');
    const admin = supabaseAdmin();
    const del = admin.from('volume_tiers').delete();
    await (product_id ? del.eq('product_id', product_id) : del.is('product_id', null));
    if (tiers.length) {
      const { error } = await admin.from('volume_tiers').insert(tiers.map((t) => ({ ...t, product_id })));
      if (error) throw new HttpError(400, error.message);
    }
    return NextResponse.json({ ok: true });
  });
}
