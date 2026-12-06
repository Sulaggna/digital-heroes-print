import { NextResponse, type NextRequest } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';
import { productSchema } from '@/lib/admin-schemas';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await apiUser('admin');
    const { id } = await params;
    const parsed = productSchema.partial().safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    const { error } = await supabaseAdmin().from('products').update(parsed.data).eq('id', id);
    if (error) throw new HttpError(400, error.message);
    return NextResponse.json({ ok: true });
  });
}
