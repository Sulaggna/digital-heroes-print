import { NextResponse, type NextRequest } from 'next/server';
import { apiUser, handle } from '@/lib/auth';
import { generateOrderFiles } from '@/lib/orders';

export const runtime = 'nodejs';
export const maxDuration = 300; // large CSV merges

// Regenerate production files from the approved proofs (approval gate enforced inside).
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await apiUser('admin');
    const { id } = await params;
    const r = await generateOrderFiles(id);
    return NextResponse.json({ ok: true, ...r });
  });
}
