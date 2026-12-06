// Pricing engine (PRD §5). Pure and shared by the browser calculator and the
// server, which re-prices every line at checkout so a tampered client price
// can never reach an order.
//
//   unit      = max(min_unit, (base_unit + area_cm² × rate_per_cm2) × material × finish)
//   discount  = highest volume tier whose min_qty ≤ quantity
//   line      = round(unit × (1 − discount)) × quantity + setup_fee
//   All prices are tax-inclusive; the tax portion is backed out for display.

import type { ItemConfig, PricingRule, ProductConfigSchema, VolumeTier } from './types';

export interface PriceInput {
  config: ProductConfigSchema;
  pricing: PricingRule;
  tiers: VolumeTier[];
  item: ItemConfig;
  taxRate: number; // e.g. 18 for 18 %
}

export interface PriceQuote {
  ok: true;
  areaCm2: number;
  listUnit: number;
  discountPct: number;
  unit: number;
  quantity: number;
  setupFee: number;
  total: number; // tax-inclusive
  taxPortion: number;
  exTax: number;
  savings: number;
  nextTier: { min_qty: number; discount_pct: number; unitAtTier: number } | null;
}

export interface PriceError {
  ok: false;
  errors: Record<string, string>;
}

export function validateItem(config: ProductConfigSchema, item: ItemConfig): Record<string, string> {
  const e: Record<string, string> = {};
  const s = config.sizes;
  if (!Number.isFinite(item.width_mm) || !Number.isFinite(item.height_mm) || item.width_mm <= 0 || item.height_mm <= 0) {
    e.size = 'Enter a width and a height in millimetres.';
  } else if (!fitsBounds(config, item.width_mm, item.height_mm)) {
    // Bounds describe the product unrotated; a portrait/landscape swap is allowed.
    e.size = `Choose a size between ${s.min_w} × ${s.min_h} mm and ${s.max_w} × ${s.max_h} mm.`;
  }
  if (!config.materials.some((m) => m.key === item.material)) e.material = 'Choose a material.';
  if (!config.finishes.some((f) => f.key === item.finish)) e.finish = 'Choose a finish.';
  if (!config.orientations.includes(item.orientation)) e.orientation = 'This orientation is not available.';
  const q = config.quantity;
  if (!Number.isInteger(item.quantity) || item.quantity < q.min) e.quantity = `The minimum order is ${q.min}.`;
  else if (item.quantity > q.max) e.quantity = `For more than ${q.max.toLocaleString('en-IN')}, contact us for a trade price.`;
  return e;
}

/** A size fits if it is within bounds as given, or rotated 90°. */
export function fitsBounds(config: ProductConfigSchema, w: number, h: number): boolean {
  const s = config.sizes;
  const inside = (a: number, b: number) => a >= s.min_w && a <= s.max_w && b >= s.min_h && b <= s.max_h;
  return inside(w, h) || inside(h, w);
}

export function tierFor(tiers: VolumeTier[], quantity: number): VolumeTier | null {
  let best: VolumeTier | null = null;
  for (const t of tiers) if (quantity >= t.min_qty && (!best || t.min_qty > best.min_qty)) best = t;
  return best;
}

export function nextTierFor(tiers: VolumeTier[], quantity: number): VolumeTier | null {
  const above = tiers.filter((t) => t.min_qty > quantity).sort((a, b) => a.min_qty - b.min_qty);
  return above[0] ?? null;
}

/** Tiers specific to a product override the global tiers entirely. */
export function effectiveTiers<T extends VolumeTier & { product_id: string | null }>(all: T[], productId: string): VolumeTier[] {
  const own = all.filter((t) => t.product_id === productId);
  const list = own.length ? own : all.filter((t) => t.product_id === null);
  return list.map((t) => ({ min_qty: t.min_qty, discount_pct: Number(t.discount_pct) }));
}

export function listUnitPrice(config: ProductConfigSchema, pricing: PricingRule, item: ItemConfig): number {
  const areaCm2 = (item.width_mm * item.height_mm) / 100;
  const material = config.materials.find((m) => m.key === item.material)?.multiplier ?? 1;
  const finish = config.finishes.find((f) => f.key === item.finish)?.multiplier ?? 1;
  const raw = (pricing.base_unit + areaCm2 * pricing.rate_per_cm2) * material * finish;
  return Math.max(pricing.min_unit, Math.round(raw));
}

export function quote(input: PriceInput): PriceQuote | PriceError {
  const errors = validateItem(input.config, input.item);
  if (Object.keys(errors).length) return { ok: false, errors };

  const { item, pricing, tiers, taxRate } = input;
  const areaCm2 = Math.round(((item.width_mm * item.height_mm) / 100) * 100) / 100;
  const listUnit = listUnitPrice(input.config, pricing, item);
  const tier = tierFor(tiers, item.quantity);
  const discountPct = tier ? tier.discount_pct : 0;
  const unit = Math.round(listUnit * (1 - discountPct / 100));
  const total = unit * item.quantity + pricing.setup_fee;
  const taxPortion = Math.round((total * taxRate) / (100 + taxRate));
  const next = nextTierFor(tiers, item.quantity);

  return {
    ok: true,
    areaCm2,
    listUnit,
    discountPct,
    unit,
    quantity: item.quantity,
    setupFee: pricing.setup_fee,
    total,
    taxPortion,
    exTax: total - taxPortion,
    savings: (listUnit - unit) * item.quantity,
    nextTier: next
      ? { min_qty: next.min_qty, discount_pct: next.discount_pct, unitAtTier: Math.round(listUnit * (1 - next.discount_pct / 100)) }
      : null,
  };
}

/** Order-level totals from already-priced lines. */
export function orderTotals(lineTotals: number[], taxRate: number) {
  const total = lineTotals.reduce((a, b) => a + b, 0);
  const tax = Math.round((total * taxRate) / (100 + taxRate));
  return { total, tax, exTax: total - tax };
}

/** Starting price shown on product tiles: smallest preset, minimum quantity. */
export function fromPrice(config: ProductConfigSchema, pricing: PricingRule): number {
  const p = [...config.sizes.presets].sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? { w: config.sizes.min_w, h: config.sizes.min_h };
  const cheapestMaterial = [...config.materials].sort((a, b) => a.multiplier - b.multiplier)[0];
  const cheapestFinish = [...config.finishes].sort((a, b) => a.multiplier - b.multiplier)[0];
  return listUnitPrice(config, pricing, {
    width_mm: p.w,
    height_mm: p.h,
    material: cheapestMaterial.key,
    finish: cheapestFinish.key,
    orientation: config.orientations[0],
    quantity: config.quantity.min,
  });
}
