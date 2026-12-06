import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await apiUser();
    const parsed = z.object({ design_id: z.string().uuid() }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Missing design.');
    const supabase = await supabaseServer();
    const { data: design } = await supabase.from('designs').select('id').eq('id', parsed.data.design_id).maybeSingle();
    if (!design) throw new HttpError(404, 'Design not found.');
    const { error } = await supabase.from('cart_items').upsert({ customer_id: user.id, design_id: design.id }, { onConflict: 'customer_id,design_id' });
    if (error) throw new HttpError(400, error.message);
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(req: NextRequest) {
  return handle(async () => {
    await apiUser();
    const id = req.nextUrl.searchParams.get('design_id');
    if (!id) throw new HttpError(400, 'Missing design.');
    const supabase = await supabaseServer();
    await supabase.from('cart_items').delete().eq('design_id', id);
    return NextResponse.json({ ok: true });
  });
}
