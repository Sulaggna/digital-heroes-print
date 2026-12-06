'use client';
import { FONTS } from '@/lib/fonts';
import type { MeasureEm } from '@/lib/fit';

// Load the exact TTFs the server uses, so the canvas measures the same glyphs.
let loading: Promise<void> | null = null;
export function loadDesignerFonts(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  loading ??= Promise.all(
    FONTS.map(async (f) => {
      const face = new FontFace(cssFamily(f.family), `url(/fonts/${f.file})`);
      await face.load();
      document.fonts.add(face);
    }),
  ).then(() => undefined);
  return loading;
}

/** Each font file is registered as its own family so weight never gets synthesised. */
export function cssFamily(family: string) {
  return `DH ${family}`;
}

let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();
export const measureEmClient: MeasureEm = (text, family) => {
  const k = `${family}\u0000${text}`;
  const hit = cache.get(k);
  if (hit !== undefined) return hit;
  ctx ??= document.createElement('canvas').getContext('2d');
  if (!ctx) return text.length * 0.6;
  ctx.font = `100px "${cssFamily(family)}"`;
  const em = ctx.measureText(text).width / 100;
  if (cache.size > 5000) cache.clear();
  cache.set(k, em);
  return em;
};
