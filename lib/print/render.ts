import 'server-only';
// SVG → production PDF (vector) and PNG (raster), plus helpers for uploaded
// artwork. Runs only on the server (PRD §7 "server-side where it counts").

import { PDFDocument, ensureStdFonts } from './pdfkit';
import SVGtoPDF from 'svg-to-pdfkit';
import { Resvg } from '@resvg/resvg-js';
import { PDFDocument as LibPDF } from 'pdf-lib';

export const MM_TO_PT = 72 / 25.4;
/** Longest side cap for PNG output, to keep memory sane on large laser-cut jobs. */
export const MAX_PNG_PX = 9000;

export interface PdfBoxes {
  widthMm: number; // including bleed
  heightMm: number;
  bleedMm: number;
  title: string;
}

export async function svgToPdf(svg: string, boxes: PdfBoxes): Promise<Buffer> {
  ensureStdFonts();
  const w = boxes.widthMm * MM_TO_PT;
  const h = boxes.heightMm * MM_TO_PT;
  const doc = new PDFDocument({ size: [w, h], margin: 0, autoFirstPage: false, info: { Title: boxes.title, Creator: 'Digital Heroes print engine' }, pdfVersion: '1.6' });
  doc.addPage({ size: [w, h], margin: 0 });
  setBoxes(doc, w, h, boxes.bleedMm * MM_TO_PT);
  SVGtoPDF(doc, svg, 0, 0, { width: w, height: h, preserveAspectRatio: 'none', assumePt: false });
  return finish(doc);
}

function setBoxes(doc: PDFKit.PDFDocument, w: number, h: number, bleed: number) {
  // TrimBox/BleedBox tell the RIP where the finished edge is.
  const dict = (doc.page as unknown as { dictionary: { data: Record<string, unknown> } }).dictionary.data;
  dict.BleedBox = [0, 0, w, h];
  dict.TrimBox = [bleed, bleed, w - bleed, h - bleed];
}

function finish(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

export function pngSize(widthMm: number, heightMm: number, dpi: number) {
  let px = Math.round((widthMm / 25.4) * dpi);
  let py = Math.round((heightMm / 25.4) * dpi);
  let effectiveDpi = dpi;
  const longest = Math.max(px, py);
  if (longest > MAX_PNG_PX) {
    const k = MAX_PNG_PX / longest;
    px = Math.round(px * k);
    py = Math.round(py * k);
    effectiveDpi = Math.round(dpi * k);
  }
  return { px, py, dpi: effectiveDpi };
}

export function svgToPng(svg: string, widthPx: number): Buffer {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: widthPx }, font: { loadSystemFonts: false } });
  return Buffer.from(r.render().asPng());
}

/** Rasterise an uploaded SVG logo so it can be embedded in both PDF and PNG output. */
export function rasteriseSvgLogo(svgBytes: Buffer, widthPx = 2400): Buffer {
  return svgToPng(svgBytes.toString('utf8'), widthPx);
}

/**
 * Place an uploaded PDF/AI (PDF-compatible) as the full bleed area of a new
 * production page: scaled to cover, centred, with Trim/Bleed boxes set.
 */
export async function placeUploadedPdf(bytes: Uint8Array, boxes: PdfBoxes): Promise<Buffer> {
  const src = await LibPDF.load(bytes, { ignoreEncryption: true });
  const out = await LibPDF.create();
  out.setTitle(boxes.title);
  out.setCreator('Digital Heroes print engine');
  const [embedded] = await out.embedPdf(src, [0]);
  const w = boxes.widthMm * MM_TO_PT;
  const h = boxes.heightMm * MM_TO_PT;
  const page = out.addPage([w, h]);
  const k = Math.max(w / embedded.width, h / embedded.height);
  const dw = embedded.width * k;
  const dh = embedded.height * k;
  page.drawPage(embedded, { x: (w - dw) / 2, y: (h - dh) / 2, width: dw, height: dh });
  const b = boxes.bleedMm * MM_TO_PT;
  page.setBleedBox(0, 0, w, h);
  page.setTrimBox(b, b, w - 2 * b, h - 2 * b);
  return Buffer.from(await out.save());
}

export async function mergePdfs(buffers: Uint8Array[], title: string): Promise<Buffer> {
  const out = await LibPDF.create();
  out.setTitle(title);
  for (const buf of buffers) {
    const src = await LibPDF.load(buf);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return Buffer.from(await out.save());
}

export function dataUri(mime: string, bytes: Buffer) {
  return `data:${mime};base64,${bytes.toString('base64')}`;
}
