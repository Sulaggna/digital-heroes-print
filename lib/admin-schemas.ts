import { z } from 'zod';
import { FONTS } from './fonts';

const option = z.object({ key: z.string().regex(/^[a-z0-9-]+$/), label: z.string().min(1), multiplier: z.number().positive().max(20) });

export const productSchema = z.object({
  name: z.string().trim().min(2).max(80),
  summary: z.string().max(200),
  description: z.string().max(2000),
  active: z.boolean(),
  supports_csv: z.boolean(),
  sort: z.number().int(),
  config: z.object({
    sizes: z.object({
      min_w: z.number().positive(), max_w: z.number().positive(), min_h: z.number().positive(), max_h: z.number().positive(),
      presets: z.array(z.object({ label: z.string().min(1), w: z.number().positive(), h: z.number().positive() })).max(12),
    }).refine((s) => s.min_w <= s.max_w && s.min_h <= s.max_h, 'Minimum sizes must not exceed maximum sizes'),
    materials: z.array(option).min(1),
    finishes: z.array(option).min(1),
    orientations: z.array(z.enum(['landscape', 'portrait'])).min(1),
    quantity: z.object({ min: z.number().int().min(1), max: z.number().int().min(1), step: z.number().int().min(1) }),
  }),
  pricing: z.object({ base_unit: z.number().int().min(0), rate_per_cm2: z.number().min(0), setup_fee: z.number().int().min(0), min_unit: z.number().int().min(0) }),
  print_spec: z.object({ bleed_mm: z.number().min(0).max(10), safe_mm: z.number().min(0).max(30), dpi: z.number().int().min(72).max(1200), corner_radius_mm: z.number().min(0).max(50) }),
});

const fraction = z.number().min(0).max(1);
export const templateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  background: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  active: z.boolean(),
  is_default: z.boolean(),
  elements: z.array(z.object({
    type: z.enum(['text', 'rect']),
    key: z.string().regex(/^[a-z0-9_-]*$/).optional(),
    text: z.string().max(300).optional(),
    x: fraction, y: fraction, w: fraction, h: fraction,
    fontFamily: z.string().refine((f) => FONTS.some((x) => x.family === f), 'Unknown font').optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    fill: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
    fit: z.object({ mode: z.enum(['shrink', 'none']), minPt: z.number().min(2), maxPt: z.number().min(2).nullable(), tracking: z.number(), minTracking: z.number() }).optional(),
  }).refine((e) => e.x + e.w <= 1.0001 && e.y + e.h <= 1.0001, 'Element must stay inside the print area')).max(40),
});
