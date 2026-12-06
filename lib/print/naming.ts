// Production file naming (PRD §7): OrderID_ProductType_Date_Output,
// grouped in one directory per order.
//   DH10001/DH10001_race-bibs_20261206_L1-print.pdf
//   DH10001/DH10001_race-bibs_20261206_L1-row0042.pdf

export function yyyymmdd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`;
}

function safe(s: string) {
  return s.replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'item';
}

export function outputName(orderNumber: string, productType: string, date: Date, output: string): string {
  return `${orderNumber}_${safe(productType)}_${yyyymmdd(date)}_${output}`;
}

export function orderDir(orderNumber: string) {
  return orderNumber;
}

export function outputPath(orderNumber: string, productType: string, date: Date, output: string): string {
  return `${orderDir(orderNumber)}/${outputName(orderNumber, productType, date, output)}`;
}

export const outputs = {
  print: (line: number, ext: 'pdf' | 'png') => `L${line}-print.${ext}`,
  row: (line: number, row: number, ext: 'pdf' | 'png') => `L${line}-row${String(row).padStart(4, '0')}.${ext}`,
  merged: (line: number) => `L${line}-merged.pdf`,
  bundle: () => `bundle.zip`,
};
