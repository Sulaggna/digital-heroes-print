import { describe, it, expect } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { PDFDocument, PDFName, PDFArray } from 'pdf-lib';
import JSZip from 'jszip';
import { documentFromTemplate } from '@/lib/design';
import { buildItemFiles, renderProofPng } from '@/lib/print/build';
import { renderSvg } from '@/lib/print/svg';
import { MM_TO_PT } from '@/lib/print/render';
import { bibSpec, bibTemplate } from './catalogue';

const OUT = 'tmp/print-test';
mkdirSync(OUT, { recursive: true });
const date = new Date('2026-12-06T00:00:00Z');
const doc = documentFromTemplate(bibTemplate, { width_mm: 210, height_mm: 148 }, bibSpec);

function pngDims(buf: Buffer) {
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

describe('print-file engine', () => {
  it('outlines text so no fonts are needed downstream', () => {
    const r = renderSvg(doc);
    expect(r.svg).not.toContain('<text');
    expect(r.svg).toContain('<path d="M');
    expect(r.widthMm).toBe(216);
    expect(r.heightMm).toBe(154);
  });

  it('produces a print-ready PDF with bleed and trim boxes, and a 300 dpi PNG', async () => {
    const { files } = await buildItemFiles({ orderNumber: 'DH10001', productType: 'race-bibs', date, line: 1, spec: bibSpec, document: doc });
    expect(files.map((f) => f.name)).toEqual(['DH10001_race-bibs_20261206_L1-print.pdf', 'DH10001_race-bibs_20261206_L1-print.png']);
    const pdfFile = files[0];
    writeFileSync(`${OUT}/${pdfFile.name}`, pdfFile.bytes);
    writeFileSync(`${OUT}/${files[1].name}`, files[1].bytes);
    const pdf = await PDFDocument.load(pdfFile.bytes);
    const page = pdf.getPage(0);
    expect(page.getWidth()).toBeCloseTo(216 * MM_TO_PT, 1);
    expect(page.getHeight()).toBeCloseTo(154 * MM_TO_PT, 1);
    const trim = page.node.lookup(PDFName.of('TrimBox'), PDFArray).asArray().map((n) => Number(n.toString()));
    expect(trim[0]).toBeCloseTo(3 * MM_TO_PT, 1);
    const { w, h } = pngDims(files[1].bytes);
    expect(w).toBe(Math.round((216 / 25.4) * 300));
    expect(h).toBeGreaterThan(1800);
  });

  it('merges a CSV into one artwork per row, a merged PDF and a zip bundle', async () => {
    const rows = [
      { number: '1', name: 'ASHA' },
      { number: '27', name: 'VENKATARAMAN SUBRAMANIAM IYER' },
      { number: '1042', name: 'PRIYA SHARMA' },
    ];
    const { files } = await buildItemFiles({ orderNumber: 'DH10002', productType: 'race-bibs', date, line: 1, spec: bibSpec, document: doc, rows });
    const rowPdfs = files.filter((f) => f.kind === 'row_pdf');
    const rowPngs = files.filter((f) => f.kind === 'row_png');
    expect(rowPdfs).toHaveLength(3);
    expect(rowPngs).toHaveLength(3);
    expect(rowPdfs[1].name).toBe('DH10002_race-bibs_20261206_L1-row0002.pdf');
    const merged = files.find((f) => f.kind === 'merged_pdf')!;
    expect((await PDFDocument.load(merged.bytes)).getPageCount()).toBe(3);
    const zip = await JSZip.loadAsync(files.find((f) => f.kind === 'bundle_zip')!.bytes);
    expect(Object.keys(zip.files)).toHaveLength(7);
    rowPngs.forEach((f) => writeFileSync(`${OUT}/${f.name}`, f.bytes));
    writeFileSync(`${OUT}/${merged.name}`, merged.bytes);
  });

  it('renders a watermarked proof preview with the same engine', () => {
    const png = renderProofPng(doc, {}, 2, 4);
    writeFileSync(`${OUT}/proof-v2.png`, png);
    expect(pngDims(png).w).toBe(1400);
  });

  it('places an uploaded PNG over the full bleed area', async () => {
    const png = renderProofPng(doc, {}, 1, 0, 400);
    const { files } = await buildItemFiles({
      orderNumber: 'DH10003', productType: 'custom-labels', date, line: 2, spec: bibSpec,
      upload: { bytes: png, mime: 'image/png', widthMm: 100, heightMm: 70 },
    });
    expect(files.map((f) => f.kind)).toEqual(['print_pdf', 'print_png']);
  });

  it('places an uploaded PDF as vector with no PNG', async () => {
    const src = await PDFDocument.create();
    src.addPage([300, 200]).drawRectangle({ x: 10, y: 10, width: 100, height: 50 });
    const bytes = Buffer.from(await src.save());
    const { files, warnings } = await buildItemFiles({
      orderNumber: 'DH10004', productType: 'custom-labels', date, line: 1, spec: bibSpec,
      upload: { bytes, mime: 'application/pdf', widthMm: 100, heightMm: 70 },
    });
    expect(files.map((f) => f.kind)).toEqual(['print_pdf']);
    expect(warnings[0]).toMatch(/no PNG/);
  });
});
