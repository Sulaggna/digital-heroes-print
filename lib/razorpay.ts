import 'server-only';
// Razorpay Orders + Payments API (test mode keys work the same way).
// Docs: https://razorpay.com/docs/api/orders/ and /payments/
import { serverEnv } from './env';

const API = 'https://api.razorpay.com/v1';

export function razorpayConfig() {
  return serverEnv().razorpay;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const cfg = razorpayConfig();
  if (!cfg) throw new Error('Razorpay is not configured.');
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (body as { error?: { description?: string } }).error?.description ?? `Razorpay error ${r.status}`;
    throw new Error(msg);
  }
  return body as T;
}

export interface RzOrder { id: string; amount: number; currency: string; status: 'created' | 'attempted' | 'paid'; receipt: string }
export interface RzPayment { id: string; order_id: string; amount: number; currency: string; status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed'; method: string; error_description?: string | null }

export function createOrder(amount: number, currency: string, receipt: string, notes: Record<string, string>) {
  return call<RzOrder>('/orders', { method: 'POST', body: JSON.stringify({ amount, currency, receipt, notes }) });
}

export function fetchPayment(id: string) {
  return call<RzPayment>(`/payments/${encodeURIComponent(id)}`);
}

export function capturePayment(id: string, amount: number, currency: string) {
  return call<RzPayment>(`/payments/${encodeURIComponent(id)}/capture`, { method: 'POST', body: JSON.stringify({ amount, currency }) });
}
