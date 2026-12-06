import 'server-only';
// Design document → SVG, the single source for proofs, PDFs and PNGs.
// Text is converted to outlines with the same font files the designer uses,
// so the approved proof and the print file cannot drift apart, and the
// printer never needs our fonts installed.

import type { DesignDocument, DesignElement, TextElement } from '../types';
import { fitText, PT_TO_MM, type FitResult } from '../fit';
import { loadFont, measureEm } from './fonts-server';

export interface RenderOptions {
  /** Map from image element src → data URI (already fetched and rasterised). */
  images?: Record<string, string>;
  /** Draw trim, safe and print-area guides plus a proof watermark. */
  proof?: { version: number; label?: string } | null;
  /** Extra outline shape for products with rounded corners (proof only). */
  cornerRadiusMm?: number;
}

export interface RenderedSvg {
  svg: string;
  widthMm: number; // including bleed
  heightMm: number;
  overflow: { elementId: string; key?: string; text: string }[];
}

export function fitFor(el: TextElement): FitResult {
  return fitText(el.text, el.fontFamily, el.w, el.h, el.fit, measureEm);
}

export function textOutline(el: TextElement, fit: FitResult): string {
  const font = loadFont(el.fontFamily);
  const sizeMm = fit.sizePt * PT_TO_MM;
  const s = sizeMm / font.unitsPerEm;
  const trackMm = fit.tracking * sizeMm;
  const run = font.layout(el.text);

  const left = el.cx - el.w / 2;
  const startX = el.align === 'left' ? left : el.align === 'right' ? left + el.w - fit.widthMm : el.cx - fit.widthMm / 2;
  // Optical vertical centring on the cap height (looks right for numbers and caps).
  const baseline = el.cy + (font.capHeight * s) / 2;

  let pen = startX;
  const parts: string[] = [];
  run.glyphs.forEach((g, i) => {
    const pos = run.positions[i];
    const d = g.path.scale(s, -s).translate(pen + pos.xOffset * s, baseline - pos.yOffset * s).toSVG();
    if (d) parts.push(d);
    pen += pos.xAdvance * s + (i < run.glyphs.length - 1 ? trackMm : 0);
  });
  return parts.join(' ');
}

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function n(v: number) {
  return Math.round(v * 1000) / 1000;
}

function rot(el: DesignElement) {
  return el.rotation ? ` transform="rotate(${n(el.rotation)} ${n(el.cx)} ${n(el.cy)})"` : '';
}

export function renderSvg(doc: DesignDocument, opts: RenderOptions = {}): RenderedSvg {
  const b = doc.bleed_mm;
  const W = doc.width_mm + 2 * b;
  const H = doc.height_mm + 2 * b;
  const overflow: RenderedSvg['overflow'] = [];
  const body: string[] = [];

  body.push(`<rect x="${-b}" y="${-b}" width="${n(W)}" height="${n(H)}" fill="${doc.background}"/>`);

  for (const el of doc.elements) {
    if (el.type === 'rect') {
      const r = el.radius ? ` rx="${n(el.radius)}"` : '';
      body.push(`<rect x="${n(el.cx - el.w / 2)}" y="${n(el.cy - el.h / 2)}" width="${n(el.w)}" height="${n(el.h)}"${r} fill="${el.fill}"${rot(el)}/>`);
    } else if (el.type === 'image') {
      const uri = opts.images?.[el.src];
      if (!uri) continue;
      body.push(
        `<image x="${n(el.cx - el.w / 2)}" y="${n(el.cy - el.h / 2)}" width="${n(el.w)}" height="${n(el.h)}" preserveAspectRatio="xMidYMid ${el.cover ? 'slice' : 'meet'}" href="${uri}" xlink:href="${uri}"${rot(el)}/>`,
      );
    } else if (el.type === 'text') {
      if (!el.text.trim()) continue;
      const fit = fitFor(el);
      if (fit.overflow) overflow.push({ elementId: el.id, key: el.key, text: el.text });
      const d = textOutline(el, fit);
      if (d) body.push(`<path d="${d}" fill="${el.color}"${rot(el)}/>`);
    }
  }

  if (opts.proof) body.push(proofOverlay(doc, opts.proof, opts.cornerRadiusMm ?? 0));

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${n(W)}mm" height="${n(H)}mm" viewBox="0 0 ${n(W)} ${n(H)}">` +
    `<g transform="translate(${b} ${b})">${body.join('')}</g></svg>`;
  return { svg, widthMm: W, heightMm: H, overflow };
}

function proofOverlay(doc: DesignDocument, proof: { version: number; label?: string }, radius: number): string {
  const a = doc.printArea;
  const lw = Math.max(0.15, Math.min(doc.width_mm, doc.height_mm) / 400);
  const out: string[] = [];
  // Trim line (solid), print area (dashed cyan).
  out.push(`<rect x="0" y="0" width="${n(doc.width_mm)}" height="${n(doc.height_mm)}" rx="${n(radius)}" fill="none" stroke="#23272E" stroke-width="${n(lw)}"/>`);
  out.push(`<rect x="${n(a.x)}" y="${n(a.y)}" width="${n(a.w)}" height="${n(a.h)}" fill="none" stroke="#009FE3" stroke-width="${n(lw)}" stroke-dasharray="${n(lw * 6)} ${n(lw * 4)}"/>`);
  // Diagonal watermark, outlined with the UI font.
  const label = proof.label ?? `PROOF v${proof.version}`;
  const wm: TextElement = {
    id: 'wm', type: 'text', text: label, fontFamily: 'Poppins Bold', color: '#E6007E', align: 'center',
    cx: doc.width_mm / 2, cy: doc.height_mm / 2, w: doc.width_mm * 0.8, h: doc.height_mm * 0.25, rotation: 0,
    fit: { mode: 'shrink', minPt: 4, maxPt: null, tracking: 0.08, minTracking: 0 },
  };
  const fit = fitFor(wm);
  const angle = (-Math.atan2(doc.height_mm, doc.width_mm) * 180) / Math.PI;
  out.push(
    `<path d="${textOutline(wm, fit)}" fill="#E6007E" fill-opacity="0.16" transform="rotate(${n(angle)} ${n(wm.cx)} ${n(wm.cy)})"/>`,
  );
  return out.join('');
}

export { esc };
