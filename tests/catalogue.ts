// Test fixtures mirroring supabase/seed.sql
import type { PricingRule, PrintSpec, ProductConfigSchema, Template } from '@/lib/types';

export const bibConfig: ProductConfigSchema = {
  sizes: { min_w: 120, max_w: 250, min_h: 100, max_h: 200, presets: [{ label: 'A5', w: 210, h: 148 }] },
  materials: [{ key: 'tyvek', label: 'Tyvek', multiplier: 1 }, { key: 'synthetic', label: 'Synthetic', multiplier: 1.25 }],
  finishes: [{ key: '4-holes', label: '4 holes', multiplier: 1 }, { key: 'plain', label: 'Plain', multiplier: 0.97 }],
  orientations: ['landscape'],
  quantity: { min: 10, max: 5000, step: 1 },
};
export const bibPricing: PricingRule = { base_unit: 1500, rate_per_cm2: 3, setup_fee: 50000, min_unit: 1800 };
export const bibSpec: PrintSpec = { bleed_mm: 3, safe_mm: 4, dpi: 300, corner_radius_mm: 4 };
export const globalTiers = [
  { min_qty: 100, discount_pct: 10 }, { min_qty: 250, discount_pct: 15 }, { min_qty: 500, discount_pct: 20 }, { min_qty: 1000, discount_pct: 25 },
];
export const bibTemplate: Pick<Template, 'elements' | 'background'> = {
  background: '#FFFFFF',
  elements: [
    { type: 'rect', x: 0, y: 0, w: 1, h: 0.2, fill: '#E6007E' },
    { type: 'text', key: 'event', text: 'Nandi Hills Half Marathon 2026', x: 0.04, y: 0.03, w: 0.92, h: 0.14, fontFamily: 'Poppins Bold', color: '#FFFFFF', align: 'center', fit: { mode: 'shrink', minPt: 8, maxPt: 28, tracking: 0.02, minTracking: -0.03 } },
    { type: 'text', key: 'number', text: '1042', x: 0.04, y: 0.24, w: 0.92, h: 0.5, fontFamily: 'Anton', color: '#23272E', align: 'center', fit: { mode: 'shrink', minPt: 40, maxPt: 220, tracking: 0.02, minTracking: -0.04 } },
    { type: 'text', key: 'name', text: 'PRIYA SHARMA', x: 0.08, y: 0.8, w: 0.84, h: 0.14, fontFamily: 'Fira Sans Bold', color: '#23272E', align: 'center', fit: { mode: 'shrink', minPt: 10, maxPt: 30, tracking: 0.06, minTracking: -0.02 } },
  ],
};
