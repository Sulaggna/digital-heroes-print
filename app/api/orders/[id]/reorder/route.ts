import { NextResponse, type NextRequest } from 'next/server';
import { apiUser, handle } from '@/lib/auth';
import { reorder } from '@/lib/orders';
import { paymentUrl } from '@/lib/checkout';

// One-click reorder: same approved artwork, today's prices, straight to payment.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await apiUser();
    const { id } = await params;
    const order = await reorder(user, id);
    return NextResponse.json({ orderId: order.id, url: await paymentUrl(order, user.email) });
  });
}
