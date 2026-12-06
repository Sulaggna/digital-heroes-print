// Per-placeholder fitting (PRD §4, §7): shrink-to-fit, horizontal tracking,
// min/max font size. Pure: the caller supplies a measure function, so the
// browser (canvas) and the server (font outlines) share the same rules.

import type { FitRule } from './types';

export const PT_TO_MM = 25.4 / 72;
export const LINE_HEIGHT = 1.2; // single-line box height needed per font size

/** Returns the advance width of `text` in em at size 1 with zero tracking (kerning included). */
export type MeasureEm = (text: string, fontFamily: string) => number;

export interface FitResult {
  sizePt: number;
  tracking: number; // em
  widthMm: number;
  overflow: boolean; // true if it still doesn't fit at minPt + minTracking
}

export function textWidthMm(advanceEm: number, chars: number, sizePt: number, tracking: number): number {
  const gaps = Math.max(0, chars - 1);
  return (advanceEm + tracking * gaps) * sizePt * PT_TO_MM;
}

export function fitText(
  text: string,
  fontFamily: string,
  boxWmm: number,
  boxHmm: number,
  rule: FitRule,
  measure: MeasureEm,
): FitResult {
  const chars = [...text].length;
  const advance = text.length ? measure(text, fontFamily) : 0;
  // Height decides the largest size the box allows.
  const heightCapPt = boxHmm / LINE_HEIGHT / PT_TO_MM;
  let size = Math.min(rule.maxPt ?? heightCapPt, heightCapPt);
  size = Math.max(size, rule.minPt);
  let tracking = rule.tracking;

  const width = () => textWidthMm(advance, chars, size, tracking);
  if (!chars) return { sizePt: round(size), tracking, widthMm: 0, overflow: false };

  if (rule.mode === 'none' || width() <= boxWmm) {
    return { sizePt: round(size), tracking, widthMm: width(), overflow: width() > boxWmm + 0.01 };
  }

  // 1. Tighten tracking toward minTracking.
  if (chars > 1 && rule.minTracking < tracking) {
    const needed = (boxWmm / (size * PT_TO_MM) - advance) / (chars - 1);
    tracking = Math.max(rule.minTracking, Math.min(tracking, needed));
  }
  // 2. Then shrink the font, never below minPt.
  if (width() > boxWmm) {
    const perPt = (advance + tracking * Math.max(0, chars - 1)) * PT_TO_MM;
    size = Math.max(rule.minPt, boxWmm / perPt);
  }
  const w = width();
  return { sizePt: round(size), tracking: Math.round(tracking * 1000) / 1000, widthMm: w, overflow: w > boxWmm + 0.01 };
}

function round(n: number) {
  return Math.floor(n * 100) / 100;
}
