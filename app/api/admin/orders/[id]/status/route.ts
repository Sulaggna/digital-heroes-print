import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { moveOrder } from '@/lib/orders';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await apiUser('admin');
    const parsed = z.object({ to: z.enum(['quote', 'order', 'artwork', 'proof', 'production', 'completed', 'cancelled']), note: z.string().max(500).optional() }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Choose a stage.');
    const { id } = await params;
    await moveOrder(admin, id, parsed.data.to, parsed.data.note);
    return NextResponse.json({ ok: true });
  });
}
