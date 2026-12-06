// Design-document helpers shared by the designer and the server.
// Coordinates are millimetres from the trim edge's top-left corner.
// Elements are stored by their centre so rotation never moves them.

import { z } from 'zod';
import type { DesignDocument, DesignElement, ItemConfig, PrintSpec, Rect, Template, TextElement } from './types';
import { DEFAULT_FONT, FONTS } from './fonts';

export function printAreaFor(width: number, height: number, spec: PrintSpec): Rect {
  const s = Math.min(spec.safe_mm, width / 4, height / 4);
  return { x: s, y: s, w: round(width - 2 * s), h: round(height - 2 * s) };
}

let idCounter = 0;
export function newId(prefix = 'el'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function documentFromTemplate(
  template: Pick<Template, 'elements' | 'background'> | null,
  item: Pick<ItemConfig, 'width_mm' | 'height_mm'>,
  spec: PrintSpec,
  values: Record<string, string> = {},
): DesignDocument {
  const area = printAreaFor(item.width_mm, item.height_mm, spec);
  const elements: DesignElement[] = (template?.elements ?? []).map((t, i) => {
    const w = round(t.w * area.w);
    const h = round(t.h * area.h);
    const cx = round(area.x + t.x * area.w + w / 2);
    const cy = round(area.y + t.y * area.h + h / 2);
    if (t.type === 'rect') {
      return { id: `t${i}`, type: 'rect', cx, cy, w, h, rotation: 0, fill: t.fill ?? '#23272E' };
    }
    const text: TextElement = {
      id: `t${i}`,
      type: 'text',
      key: t.key,
      text: (t.key && values[t.key]) ?? t.text ?? '',
      cx, cy, w, h,
      rotation: 0,
      fontFamily: t.fontFamily ?? DEFAULT_FONT,
      color: t.color ?? '#23272E',
      align: t.align ?? 'center',
      fit: t.fit ?? { mode: 'shrink', minPt: 6, maxPt: null, tracking: 0, minTracking: -0.03 },
    };
    return text;
  });
  return {
    version: 1,
    width_mm: item.width_mm,
    height_mm: item.height_mm,
    bleed_mm: spec.bleed_mm,
    safe_mm: spec.safe_mm,
    printArea: area,
    background: template?.background ?? '#FFFFFF',
    elements,
  };
}

/** Replace placeholder text by key (CSV merge, gallery samples). Unknown keys are ignored. */
export function applyValues(doc: DesignDocument, values: Record<string, string>): DesignDocument {
  return {
    ...doc,
    elements: doc.elements.map((el) =>
      el.type === 'text' && el.key && values[el.key] !== undefined ? { ...el, text: String(values[el.key]) } : el,
    ),
  };
}

export function placeholderKeys(doc: DesignDocument | null): string[] {
  if (!doc) return [];
  return doc.elements.flatMap((e) => (e.type === 'text' && e.key ? [e.key] : []));
}

// ---------- print-area constraints -------------------------------------

/** Axis-aligned bounds of a rotated element. */
export function rotatedBounds(el: Pick<DesignElement, 'cx' | 'cy' | 'w' | 'h' | 'rotation'>): Rect {
  const a = (el.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(a));
  const sin = Math.abs(Math.sin(a));
  const bw = el.w * cos + el.h * sin;
  const bh = el.w * sin + el.h * cos;
  return { x: el.cx - bw / 2, y: el.cy - bh / 2, w: bw, h: bh };
}

const EPS = 0.01;

export function isInside(el: Pick<DesignElement, 'cx' | 'cy' | 'w' | 'h' | 'rotation'>, area: Rect): boolean {
  const b = rotatedBounds(el);
  return b.x >= area.x - EPS && b.y >= area.y - EPS && b.x + b.w <= area.x + area.w + EPS && b.y + b.h <= area.y + area.h + EPS;
}

/**
 * Bring an element back inside the print area: scale it down if its rotated
 * bounds are bigger than the area, then move its centre inside.
 */
export function clampElement<T extends DesignElement>(el: T, area: Rect): T {
  let { w, h } = el;
  let b = rotatedBounds({ ...el, w, h });
  const scale = Math.min(1, area.w / b.w, area.h / b.h);
  if (scale < 1) {
    w = round(w * scale * 0.999);
    h = round(h * scale * 0.999);
    b = rotatedBounds({ ...el, w, h });
  }
  const cx = clamp(el.cx, area.x + b.w / 2, area.x + area.w - b.w / 2);
  const cy = clamp(el.cy, area.y + b.h / 2, area.y + area.h - b.h / 2);
  return { ...el, w, h, cx: round(cx), cy: round(cy) };
}

/** Re-fit a document to a new trim size (e.g. the customer changes size after designing). */
export function resizeDocument(doc: DesignDocument, width: number, height: number, spec: PrintSpec): DesignDocument {
  const area = printAreaFor(width, height, spec);
  const sx = area.w / doc.printArea.w;
  const sy = area.h / doc.printArea.h;
  const s = Math.min(sx, sy);
  return {
    ...doc,
    width_mm: width,
    height_mm: height,
    bleed_mm: spec.bleed_mm,
    safe_mm: spec.safe_mm,
    printArea: area,
    elements: doc.elements.map((el) =>
      clampElement(
        {
          ...el,
          cx: round(area.x + (el.cx - doc.printArea.x) * sx),
          cy: round(area.y + (el.cy - doc.printArea.y) * sy),
          w: round(el.type === 'image' ? el.w * s : el.w * sx),
          h: round(el.type === 'image' ? el.h * s : el.h * sy),
        },
        area,
      ),
    ),
  };
}

export interface DocumentIssue {
  elementId: string;
  message: string;
}

/** Server-side gate: nothing outside the print area can be ordered. */
export function documentIssues(doc: DesignDocument): DocumentIssue[] {
  const issues: DocumentIssue[] = [];
  for (const el of doc.elements) {
    if (!isInside(el, doc.printArea)) issues.push({ elementId: el.id, message: 'Element is outside the printable area.' });
  }
  return issues;
}

// ---------- validation ---------------------------------------------------

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const num = z.number().finite();
const base = { id: z.string().min(1).max(64), cx: num, cy: num, w: num.positive(), h: num.positive(), rotation: num.min(-360).max(360), locked: z.boolean().optional() };
const fontFamily = z.string().refine((f) => FONTS.some((x) => x.family === f), 'Unknown font');

export const designDocumentSchema = z.object({
  version: z.literal(1),
  width_mm: num.positive(),
  height_mm: num.positive(),
  bleed_mm: num.min(0),
  safe_mm: num.min(0),
  printArea: z.object({ x: num, y: num, w: num.positive(), h: num.positive() }),
  background: hex,
  elements: z
    .array(
      z.discriminatedUnion('type', [
        z.object({
          ...base,
          type: z.literal('text'),
          key: z.string().max(40).regex(/^[a-z0-9_-]*$/i).optional(),
          text: z.string().max(300),
          fontFamily,
          color: hex,
          align: z.enum(['left', 'center', 'right']),
          fit: z.object({ mode: z.enum(['shrink', 'none']), minPt: num.min(2).max(500), maxPt: num.min(2).max(1000).nullable(), tracking: num.min(-0.2).max(1), minTracking: num.min(-0.2).max(1) }),
        }),
        z.object({ ...base, type: z.literal('image'), src: z.string().min(1).max(400), mime: z.string().max(100), naturalW: num.optional(), naturalH: num.optional(), cover: z.boolean().optional() }),
        z.object({ ...base, type: z.literal('rect'), fill: hex, radius: num.min(0).optional() }),
      ]),
    )
    .max(60),
});

function clamp(v: number, lo: number, hi: number) {
  if (lo > hi) return (lo + hi) / 2;
  return Math.min(hi, Math.max(lo, v));
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}
