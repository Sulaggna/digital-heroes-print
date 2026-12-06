import { describe, it, expect } from 'vitest';
import { fitText, PT_TO_MM } from '@/lib/fit';
import { clampElement, documentFromTemplate, isInside, rotatedBounds, resizeDocument, documentIssues, applyValues, designDocumentSchema } from '@/lib/design';
import { parseCsv } from '@/lib/csv';
import { outputName, outputPath, outputs } from '@/lib/print/naming';
import { bibSpec, bibTemplate } from './catalogue';

// 0.6 em per character, like a typical sans
const measure = (t: string) => t.length * 0.6;
const rule = { mode: 'shrink' as const, minPt: 8, maxPt: 40, tracking: 0.05, minTracking: -0.03 };

describe('text fitting', () => {
  it('keeps the max size when text fits', () => {
    const r = fitText('HI', 'x', 100, 30, rule, measure);
    expect(r.sizePt).toBe(40);
    expect(r.overflow).toBe(false);
  });

  it('caps size by box height', () => {
    const r = fitText('HI', 'x', 100, 5, { ...rule, maxPt: null }, measure);
    expect(r.sizePt * PT_TO_MM * 1.2).toBeLessThanOrEqual(5.01);
  });

  it('tightens tracking before shrinking', () => {
    // At 40pt: advance 0.6*10=6em → 6*14.11=84.7mm + tracking 0.05*9*14.11=6.35 → 91mm
    const r = fitText('ABCDEFGHIJ', 'x', 88, 30, rule, measure);
    expect(r.sizePt).toBe(40);
    expect(r.tracking).toBeLessThan(0.05);
    expect(r.overflow).toBe(false);
    expect(r.widthMm).toBeLessThanOrEqual(88.01);
  });

  it('shrinks to fit long names, but never below the minimum', () => {
    const long = fitText('VENKATARAMAN SUBRAMANIAM', 'x', 60, 30, rule, measure);
    expect(long.sizePt).toBeLessThan(40);
    expect(long.sizePt).toBeGreaterThanOrEqual(8);
    expect(long.widthMm).toBeLessThanOrEqual(60.01);
    expect(long.overflow).toBe(false);
    const tooLong = fitText('X'.repeat(200), 'x', 60, 30, rule, measure);
    expect(tooLong.sizePt).toBe(8);
    expect(tooLong.overflow).toBe(true);
  });

  it('does not shrink when fitting is off', () => {
    const r = fitText('X'.repeat(50), 'x', 60, 30, { ...rule, mode: 'none' }, measure);
    expect(r.sizePt).toBe(40);
    expect(r.overflow).toBe(true);
  });
});

describe('print-area constraints', () => {
  const doc = documentFromTemplate(bibTemplate, { width_mm: 210, height_mm: 148 }, bibSpec);

  it('builds template elements inside the print area at any size', () => {
    expect(doc.printArea).toEqual({ x: 4, y: 4, w: 202, h: 140 });
    for (const el of doc.elements) expect(isInside(el, doc.printArea)).toBe(true);
    const small = documentFromTemplate(bibTemplate, { width_mm: 120, height_mm: 100 }, bibSpec);
    for (const el of small.elements) expect(isInside(el, small.printArea)).toBe(true);
  });

  it('pulls a dragged element back inside', () => {
    const el = { ...doc.elements[1], cx: 500, cy: -50 };
    const c = clampElement(el, doc.printArea);
    expect(isInside(c, doc.printArea)).toBe(true);
  });

  it('accounts for rotation and shrinks oversized elements', () => {
    const el = { ...doc.elements[2], rotation: 45 };
    const b = rotatedBounds(el);
    expect(b.w).toBeGreaterThan(el.w * 0.7);
    const c = clampElement(el, doc.printArea);
    expect(isInside(c, doc.printArea)).toBe(true);
    expect(c.w).toBeLessThan(el.w);
  });

  it('flags elements outside the print area', () => {
    const bad = { ...doc, elements: [{ ...doc.elements[1], cx: 0 }] };
    expect(documentIssues(bad)).toHaveLength(1);
    expect(documentIssues(doc)).toHaveLength(0);
  });

  it('keeps everything inside after a resize', () => {
    const r = resizeDocument(doc, 130, 110, bibSpec);
    for (const el of r.elements) expect(isInside(el, r.printArea)).toBe(true);
  });

  it('merges placeholder values', () => {
    const m = applyValues(doc, { number: '7', name: 'ARJUN' });
    const texts = m.elements.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text);
    expect(texts).toEqual(['Nandi Hills Half Marathon 2026', '7', 'ARJUN']);
  });

  it('validates documents', () => {
    expect(designDocumentSchema.safeParse(doc).success).toBe(true);
    const bad = { ...doc, elements: [{ ...doc.elements[1], fontFamily: 'Comic Sans' }] };
    expect(designDocumentSchema.safeParse(bad).success).toBe(false);
  });
});

describe('CSV merge input', () => {
  it('matches columns to placeholders case-insensitively', () => {
    const r = parseCsv('Number,Name,Club\n1,Asha,BRC\n2,,BRC\n', ['number', 'name', 'event']);
    expect(r.rows).toHaveLength(2);
    expect(r.matched).toEqual(['number', 'name']);
    expect(r.unusedColumns).toEqual(['club']);
    expect(r.missingPlaceholders).toEqual(['event']);
    expect(r.emptyCells).toEqual([{ row: 3, column: 'name' }]);
    expect(r.errors).toEqual([]);
  });

  it('explains files that cannot be used', () => {
    expect(parseCsv('foo,bar\n1,2', ['number']).errors[0]).toMatch(/number/);
    expect(parseCsv('number\n', ['number']).errors[0]).toMatch(/no data rows/);
  });
});

describe('file naming', () => {
  it('follows OrderID_ProductType_Date_Output in an order directory', () => {
    const d = new Date('2026-12-06T10:00:00Z');
    expect(outputName('DH10001', 'race-bibs', d, outputs.print(1, 'pdf'))).toBe('DH10001_race-bibs_20261206_L1-print.pdf');
    expect(outputPath('DH10001', 'Race Bibs!', d, outputs.row(2, 42, 'png'))).toBe('DH10001/DH10001_race-bibs_20261206_L2-row0042.png');
  });
});
