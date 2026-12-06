import 'server-only';
// Turns one approved order line into production files. Pure apart from CPU:
// inputs are bytes and documents, output is a list of named buffers, so it
// is unit-tested without Supabase (see tests/print.test.ts).

import JSZip from 'jszip';
import type { DesignDocument, PrintSpec } from '../types';
import { applyValues } from '../design';
import { renderSvg } from './svg';
import { dataUri, mergePdfs, placeUploadedPdf, pngSize, rasteriseSvgLogo, svgToPdf, svgToPng } from './render';
import { outputName, outputs } from './naming';

export interface BuiltFile {
  kind: 'print_pdf' | 'print_png' | 'row_pdf' | 'row_png' | 'merged_pdf' | 'bundle_zip';
  name: string;
  bytes: Buffer;
  rowIndex?: number;
  contentType: string;
}

export interface ItemInput {
  orderNumber: string;
  productType: string; // product slug
  date: Date;
  line: number;
  spec: PrintSpec;
  /** Designer artwork. */
  document?: DesignDocument | null;
  /** Finished artwork upload (used when there is no document). */
  upload?: { bytes: Buffer; mime: string; widthMm: number; heightMm: number } | null;
  /** Variable-data rows; one artwork per row when present. */
  rows?: Record<string, string>[] | null;
  /** Image element src → { bytes, mime } */
  images?: Record<string, { bytes: Buffer; mime: string }>;
  /** Generate per-row PNGs as well as PDFs (default true up to 300 rows). */
  rowPngs?: boolean;
}

export interface BuildReport {
  files: BuiltFile[];
  warnings: string[];
}

export function imageUris(images: ItemInput['images'] = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [src, img] of Object.entries(images)) {
    if (img.mime === 'image/svg+xml') out[src] = dataUri('image/png', rasteriseSvgLogo(img.bytes));
    else out[src] = dataUri(img.mime, img.bytes);
  }
  return out;
}

/** Document that places an uploaded raster/SVG over the full bleed area. */
export function uploadDocument(src: string, mime: string, widthMm: number, heightMm: number, spec: PrintSpec): DesignDocument {
  const b = spec.bleed_mm;
  return {
    version: 1,
    width_mm: widthMm,
    height_mm: heightMm,
    bleed_mm: b,
    safe_mm: spec.safe_mm,
    printArea: { x: -b, y: -b, w: widthMm + 2 * b, h: heightMm + 2 * b },
    background: '#FFFFFF',
    elements: [{ id: 'upload', type: 'image', src, mime, cx: widthMm / 2, cy: heightMm / 2, w: widthMm + 2 * b, h: heightMm + 2 * b, rotation: 0, cover: true }],
  };
}

export async function buildItemFiles(input: ItemInput): Promise<BuildReport> {
  const { orderNumber, productType, date, line, spec } = input;
  const name = (out: string) => outputName(orderNumber, productType, date, out);
  const files: BuiltFile[] = [];
  const warnings: string[] = [];
  const title = `${orderNumber} line ${line} ${productType}`;

  // --- uploaded PDF / AI: placed as a vector page, no PNG (no PDF rasteriser on the server)
  if (!input.document && input.upload) {
    const { upload } = input;
    if (upload.mime === 'application/pdf' || upload.mime === 'application/postscript' || upload.mime === 'application/illustrator') {
      const W = upload.widthMm + 2 * spec.bleed_mm;
      const H = upload.heightMm + 2 * spec.bleed_mm;
      const pdf = await placeUploadedPdf(upload.bytes, { widthMm: W, heightMm: H, bleedMm: spec.bleed_mm, title });
      files.push({ kind: 'print_pdf', name: name(outputs.print(line, 'pdf')), bytes: pdf, contentType: 'application/pdf' });
      warnings.push('Uploaded PDF/AI artwork is placed as vector; no PNG is generated for it.');
      return { files, warnings };
    }
    const doc = uploadDocument('upload', upload.mime, upload.widthMm, upload.heightMm, spec);
    const images = imageUris({ upload: { bytes: upload.bytes, mime: upload.mime } });
    await renderPair(doc, images, spec, title, (ext) => name(outputs.print(line, ext)), 'print', files);
    return { files, warnings };
  }

  if (!input.document) throw new Error(`Line ${line} has no artwork.`);
  const images = imageUris(input.images);

  // --- single artwork
  if (!input.rows?.length) {
    const overflow = await renderPair(input.document, images, spec, title, (ext) => name(outputs.print(line, ext)), 'print', files);
    overflow.forEach((o) => warnings.push(`Text "${o}" is smaller than its minimum size allows.`));
    return { files, warnings };
  }

  // --- CSV variable-data merge: one artwork per row + merged PDF + zip
  const rowPdfs: Buffer[] = [];
  const pngs = input.rowPngs ?? input.rows.length <= 300;
  for (let i = 0; i < input.rows.length; i++) {
    const doc = applyValues(input.document, input.rows[i]);
    const rowFiles: BuiltFile[] = [];
    const overflow = await renderPair(doc, images, spec, `${title} row ${i + 1}`, (ext) => name(outputs.row(line, i + 1, ext)), 'row', rowFiles, pngs);
    overflow.forEach((o) => warnings.push(`Row ${i + 1}: "${o}" could not fit at the minimum size.`));
    rowFiles.forEach((f) => (f.rowIndex = i + 1));
    rowPdfs.push(rowFiles.find((f) => f.kind === 'row_pdf')!.bytes);
    files.push(...rowFiles);
  }
  files.push({ kind: 'merged_pdf', name: name(outputs.merged(line)), bytes: await mergePdfs(rowPdfs, `${title} merged`), contentType: 'application/pdf' });

  const zip = new JSZip();
  for (const f of files) zip.file(f.name, f.bytes);
  const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 3 } });
  files.push({ kind: 'bundle_zip', name: name(`L${line}-${outputs.bundle()}`), bytes, contentType: 'application/zip' });
  return { files, warnings };
}

async function renderPair(
  doc: DesignDocument,
  images: Record<string, string>,
  spec: PrintSpec,
  title: string,
  nameFor: (ext: 'pdf' | 'png') => string,
  kind: 'print' | 'row',
  out: BuiltFile[],
  png = true,
): Promise<string[]> {
  const r = renderSvg(doc, { images });
  const pdf = await svgToPdf(r.svg, { widthMm: r.widthMm, heightMm: r.heightMm, bleedMm: doc.bleed_mm, title });
  out.push({ kind: kind === 'print' ? 'print_pdf' : 'row_pdf', name: nameFor('pdf'), bytes: pdf, contentType: 'application/pdf' });
  if (png) {
    const size = pngSize(r.widthMm, r.heightMm, spec.dpi);
    out.push({ kind: kind === 'print' ? 'print_png' : 'row_png', name: nameFor('png'), bytes: svgToPng(r.svg, size.px), contentType: 'image/png' });
  }
  return r.overflow.map((o) => o.text);
}

/** Low-resolution proof preview rendered by the same engine as the print files. */
export function renderProofPng(doc: DesignDocument, images: Record<string, string>, version: number, cornerRadiusMm = 0, widthPx = 1400): Buffer {
  const r = renderSvg(doc, { images, proof: { version, label: version === 0 ? 'PREVIEW' : undefined }, cornerRadiusMm });
  return svgToPng(r.svg, widthPx);
}
