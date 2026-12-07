'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/lib/money';

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void; on(event: string, cb: (r: { error: { description: string; reason?: string } }) => void): void };
  }
}

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'));
    document.body.appendChild(s);
  });
}

type Stage = 'idle' | 'opening' | 'verifying' | 'failed';

export function RazorpayCheckout({ orderId, orderNumber, total, testMode }: { orderId: string; orderNumber: string; total: number; testMode: boolean }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setError(null);
    setStage('opening');
    try {
      await loadScript();
      const r = await fetch('/api/payments/razorpay/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId }) });
      const o = await r.json();
      if (!r.ok) throw new Error(o.error ?? 'Could not start the payment.');
      const rzp = new window.Razorpay!({
        key: o.keyId,
        amount: o.amount,
        currency: o.currency,
        order_id: o.razorpayOrderId,
        name: 'Digital Heroes Print',
        description: `Order ${o.orderNumber}`,
        prefill: o.prefill,
        notes: { order_id: orderId },
        theme: { color: '#E6007E' },
        modal: { ondismiss: () => setStage((s) => (s === 'verifying' ? s : 'idle')) },
        handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          setStage('verifying');
          const v = await fetch('/api/payments/razorpay/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId, ...resp }) });
          const j = await v.json().catch(() => ({}));
          if (!v.ok) {
            setError(j.error ?? 'We could not confirm the payment.');
            setStage('failed');
            return;
          }
          router.replace(`/dashboard/orders/${orderId}?paid=1`);
          router.refresh();
        },
      });
      rzp.on('payment.failed', (resp) => {
        setError(`Payment failed: ${resp.error.description}${resp.error.reason ? ` (${resp.error.reason.replace(/_/g, ' ')})` : ''}. No money was taken. You can try again.`);
        setStage('failed');
      });
      rzp.open();
    } catch (e) {
      setError((e as Error).message);
      setStage('failed');
    }
  }

  return (
    <div className="space-y-4">
      <button className="btn-primary w-full py-3 text-base" onClick={pay} disabled={stage === 'opening' || stage === 'verifying'}>
        {stage === 'opening' ? 'Opening secure payment…' : stage === 'verifying' ? 'Confirming your payment…' : stage === 'failed' ? `Try again: pay ${money(total)}` : `Pay ${money(total)}`}
      </button>
      {error && <p className="rounded-ctl bg-bad/10 p-3 text-sm text-bad" role="alert">{error}</p>}
      <p className="text-xs text-ink-faint">Payments for {orderNumber} are processed by Razorpay. Card details go directly to Razorpay and never touch our servers.</p>
      {testMode && (
        <div className="rounded-ctl border border-plate-line bg-plate-light p-4 text-sm">
          <p className="font-medium">Test mode: no real money moves</p>
          <p className="mt-1 text-ink-soft">Choose Card in the payment window and use:</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-ink-soft">Card number</dt><dd className="font-medium tabular-nums">5267 3181 8797 5449 <span className="font-normal text-ink-faint">(Mastercard)</span></dd>
            <dt className="text-ink-soft">or</dt><dd className="font-medium tabular-nums">4386 2894 0766 0153 <span className="font-normal text-ink-faint">(Visa)</span></dd>
            <dt className="text-ink-soft">Expiry</dt><dd>any future date, e.g. 12/30</dd>
            <dt className="text-ink-soft">CVV</dt><dd>any 3 digits, e.g. 123</dd>
          </dl>
          <p className="mt-2 text-ink-soft">On the test bank page, click <span className="font-medium text-ink">Success</span> to complete the payment, or <span className="font-medium text-ink">Failure</span> to see a declined payment. UPI also works with <span className="font-medium text-ink">success@razorpay</span>.</p>
        </div>
      )}
    </div>
  );
}
