import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyCheckoutSignature, verifyWebhookSignature } from '@/lib/razorpay-signature';

const secret = 'test_secret_123';

describe('Razorpay signatures', () => {
  it('accepts a correct checkout signature and rejects tampering', () => {
    const sig = createHmac('sha256', secret).update('order_ABC|pay_XYZ').digest('hex');
    expect(verifyCheckoutSignature('order_ABC', 'pay_XYZ', sig, secret)).toBe(true);
    expect(verifyCheckoutSignature('order_ABC', 'pay_OTHER', sig, secret)).toBe(false);
    expect(verifyCheckoutSignature('order_ABC', 'pay_XYZ', sig, 'wrong_secret')).toBe(false);
    expect(verifyCheckoutSignature('order_ABC', 'pay_XYZ', '', secret)).toBe(false);
  });

  it('verifies webhook bodies byte for byte', () => {
    const body = JSON.stringify({ event: 'order.paid', payload: {} });
    const sig = createHmac('sha256', 'whsec').update(body).digest('hex');
    expect(verifyWebhookSignature(body, sig, 'whsec')).toBe(true);
    expect(verifyWebhookSignature(body + ' ', sig, 'whsec')).toBe(false);
  });
});
