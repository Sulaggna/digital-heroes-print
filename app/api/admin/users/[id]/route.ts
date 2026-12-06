import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const me = await apiUser('admin');
    const { id } = await params;
    const parsed = z.object({ role: z.enum(['customer', 'admin']).optional(), disabled: z.boolean().optional() }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Bad request.');
    if (id === me.id && (parsed.data.role === 'customer' || parsed.data.disabled)) throw new HttpError(400, 'You cannot remove your own admin access.');
    const admin = supabaseAdmin();
    const { error } = await admin.from('profiles').update(parsed.data).eq('id', id);
    if (error) throw new HttpError(400, error.message);
    if (parsed.data.disabled !== undefined) {
      // Also block sign-in at the auth layer.
      await admin.auth.admin.updateUserById(id, { ban_duration: parsed.data.disabled ? '876000h' : 'none' });
    }
    return NextResponse.json({ ok: true });
  });
}
