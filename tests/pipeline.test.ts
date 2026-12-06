import { describe, it, expect } from 'vitest';
import { transitionBlocker, nextStage } from '@/lib/pipeline';
import { toXeroCsv } from '@/lib/xero';

const ok = { paid: true, allApproved: true, filesReady: true };

describe('pipeline rules', () => {
  it('walks the stages in order', () => {
    expect(nextStage('quote')).toBe('order');
    expect(nextStage('production')).toBe('completed');
    expect(nextStage('completed')).toBeNull();
  });
  it('blocks production until proofs are approved and files exist', () => {
    expect(transitionBlocker('proof', 'production', { ...ok, allApproved: false })).toMatch(/approved proof/);
    expect(transitionBlocker('proof', 'production', { ...ok, filesReady: false })).toMatch(/print files/);
    expect(transitionBlocker('proof', 'production', ok)).toBeNull();
  });
  it('blocks work on unpaid orders and cancelling paid ones', () => {
    expect(transitionBlocker('quote', 'order', { ...ok, paid: false })).toMatch(/not been paid/);
    expect(transitionBlocker('quote', 'cancelled', { ...ok, paid: false })).toBeNull();
    expect(transitionBlocker('order', 'cancelled', ok)).toMatch(/Refund/);
  });
  it('only completes from production', () => {
    expect(transitionBlocker('proof', 'completed', ok)).toMatch(/Production first/);
    expect(transitionBlocker('production', 'completed', ok)).toBeNull();
  });
});

describe('Xero export', () => {
  it('writes one escaped row per order line', () => {
    const csv = toXeroCsv([{
      order_number: 'DH10001', paid_at: '2026-12-06T10:00:00Z', created_at: '2026-12-05T10:00:00Z', currency: 'INR', tax_rate: 18,
      customer: { name: 'Asha, Runners Club', email: 'a@x.in' },
      items: [{ line_no: 1, product_name: 'Race bibs', quantity: 100, line_total: 268880, config: { width_mm: 210, height_mm: 148, material: 'tyvek' } }],
    }]);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('"Asha, Runners Club",a@x.in,DH10001,Line 1,2026-12-06,2026-12-06,"Race bibs 210×148 mm, tyvek",1,2688.80,200,GST on Income,INR');
  });
});
