// Variable-data CSV parsing and validation (PRD §7). Shared by the browser
// (instant feedback when the customer attaches a CSV) and the server.

import Papa from 'papaparse';

export const MAX_CSV_ROWS = 1000;

export interface CsvReport {
  rows: Record<string, string>[];
  columns: string[];
  matched: string[]; // columns that match placeholders
  missingPlaceholders: string[]; // placeholders with no column (template text is used)
  unusedColumns: string[];
  emptyCells: { row: number; column: string }[];
  errors: string[];
}

export function normaliseKey(k: string) {
  return k.trim().toLowerCase().replace(/\s+/g, '_');
}

export function parseCsv(text: string, placeholders: string[]): CsvReport {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: normaliseKey,
    transform: (v) => (v ?? '').trim(),
  });
  // Single-column files have no delimiter to detect; that is not an error.
  const errors: string[] = res.errors.filter((e) => e.type !== 'Delimiter').slice(0, 5).map((e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`);
  const columns = (res.meta.fields ?? []).filter(Boolean);
  const keys = placeholders.map(normaliseKey);
  const matched = columns.filter((c) => keys.includes(c));
  const rows = res.data;

  if (!columns.length) errors.push('The file has no header row. Put column names such as "number,name" on the first line.');
  if (columns.length && !matched.length) {
    errors.push(`None of the columns match this design. Use these column names: ${keys.join(', ')}.`);
  }
  if (rows.length === 0) errors.push('The file has no data rows.');
  if (rows.length > MAX_CSV_ROWS) errors.push(`The file has ${rows.length} rows. The limit per order line is ${MAX_CSV_ROWS}; split it into several lines.`);

  const emptyCells: CsvReport['emptyCells'] = [];
  rows.forEach((r, i) => matched.forEach((c) => { if (!r[c]) emptyCells.push({ row: i + 2, column: c }); }));

  return {
    rows,
    columns,
    matched,
    missingPlaceholders: keys.filter((k) => !columns.includes(k)),
    unusedColumns: columns.filter((c) => !keys.includes(c)),
    emptyCells,
    errors,
  };
}
