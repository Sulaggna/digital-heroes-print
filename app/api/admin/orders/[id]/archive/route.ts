import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/server';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await apiUser('admin');
    const parsed = z.object({ archived: z.boolean() }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Bad request.');
    const { id } = await params;
    await supabaseAdmin().from('orders').update({ archived: parsed.data.archived }).eq('id', id);
    return NextResponse.json({ ok: true });
  });
}
