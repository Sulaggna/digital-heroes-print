import { describe, it, expect } from 'vitest';
import { quote, effectiveTiers, fromPrice, validateItem, orderTotals } from '@/lib/pricing';
import { bibConfig, bibPricing, globalTiers } from './catalogue';

const item = { width_mm: 210, height_mm: 148, material: 'tyvek', finish: '4-holes', orientation: 'landscape' as const, quantity: 50 };
const q = (over: Partial<typeof item> = {}) => quote({ config: bibConfig, pricing: bibPricing, tiers: globalTiers, item: { ...item, ...over }, taxRate: 18 });

describe('pricing engine', () => {
  it('prices per unit by area and material', () => {
    const r = q();
    if (!r.ok) throw new Error('expected ok');
    // 210×148 mm = 310.8 cm² → 1500 + 310.8×3 = 2432.4 → 2432 paise
    expect(r.listUnit).toBe(2432);
    expect(r.discountPct).toBe(0);
    expect(r.total).toBe(2432 * 50 + 50000);
  });

  it('applies the material multiplier', () => {
    const r = q({ material: 'synthetic' });
    if (!r.ok) throw new Error();
    expect(r.listUnit).toBe(Math.round(2432.4 * 1.25));
  });

  it('starts volume discounts at 100 units', () => {
    const at99 = q({ quantity: 99 });
    const at100 = q({ quantity: 100 });
    if (!at99.ok || !at100.ok) throw new Error();
    expect(at99.discountPct).toBe(0);
    expect(at99.nextTier?.min_qty).toBe(100);
    expect(at100.discountPct).toBe(10);
    expect(at100.unit).toBe(Math.round(2432 * 0.9));
    expect(at100.savings).toBe((2432 - at100.unit) * 100);
  });

  it('uses the highest tier reached', () => {
    const r = q({ quantity: 1200 });
    if (!r.ok) throw new Error();
    expect(r.discountPct).toBe(25);
    expect(r.nextTier).toBeNull();
  });

  it('backs out tax from a tax-inclusive total', () => {
    const r = q({ quantity: 100 });
    if (!r.ok) throw new Error();
    expect(r.taxPortion).toBe(Math.round((r.total * 18) / 118));
    expect(r.exTax + r.taxPortion).toBe(r.total);
  });

  it('enforces the minimum unit price', () => {
    const r = quote({ config: bibConfig, pricing: { ...bibPricing, min_unit: 99999 }, tiers: [], item, taxRate: 18 });
    if (!r.ok) throw new Error();
    expect(r.listUnit).toBe(99999);
  });

  it('rejects sizes and quantities outside the product rules', () => {
    expect(validateItem(bibConfig, { ...item, width_mm: 400 }).size).toBeDefined();
    expect(validateItem(bibConfig, { ...item, width_mm: 148, height_mm: 210 }).size).toBeUndefined(); // rotated fits
    expect(validateItem(bibConfig, { ...item, quantity: 5 }).quantity).toMatch(/minimum/);
    expect(validateItem(bibConfig, { ...item, quantity: 10.5 }).quantity).toBeDefined();
    expect(validateItem(bibConfig, { ...item, material: 'gold' }).material).toBeDefined();
    const bad = q({ quantity: 6000 });
    expect(bad.ok).toBe(false);
  });

  it('lets product tiers override global tiers', () => {
    const all = [
      { product_id: null, min_qty: 100, discount_pct: 10 },
      { product_id: 'p1', min_qty: 5, discount_pct: 5 },
    ];
    expect(effectiveTiers(all, 'p1')).toEqual([{ min_qty: 5, discount_pct: 5 }]);
    expect(effectiveTiers(all, 'p2')).toEqual([{ min_qty: 100, discount_pct: 10 }]);
  });

  it('computes a from-price and order totals', () => {
    expect(fromPrice(bibConfig, bibPricing)).toBeGreaterThan(0);
    expect(orderTotals([118000, 11800], 18)).toEqual({ total: 129800, tax: 19800, exTax: 110000 });
  });
});
