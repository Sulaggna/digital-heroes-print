import { NextResponse, type NextRequest } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';
import { templateSchema } from '@/lib/admin-schemas';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await apiUser('admin');
    const { id } = await params;
    const parsed = templateSchema.partial().safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    const admin = supabaseAdmin();
    if (parsed.data.is_default) {
      const { data: t } = await admin.from('templates').select('product_id').eq('id', id).single();
      if (t) await admin.from('templates').update({ is_default: false }).eq('product_id', t.product_id);
    }
    const { error } = await admin.from('templates').update(parsed.data).eq('id', id);
    if (error) throw new HttpError(400, error.message);
    return NextResponse.json({ ok: true });
  });
}
