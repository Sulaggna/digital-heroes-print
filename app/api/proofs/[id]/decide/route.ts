import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { apiUser, handle, HttpError } from '@/lib/auth';
import { decideProof } from '@/lib/orders';

export const maxDuration = 300; // approval may trigger print-file generation (large CSV jobs)

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await apiUser();
    const parsed = z.object({ decision: z.enum(['approved', 'changes_requested']), note: z.string().max(2000).nullable().optional() }).safeParse(await req.json());
    if (!parsed.success) throw new HttpError(400, 'Choose approve or request changes.');
    const { id } = await params;
    await decideProof(user, id, parsed.data.decision, parsed.data.note?.trim() || null);
    return NextResponse.json({ ok: true });
  });
}
