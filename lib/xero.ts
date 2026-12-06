// Accounting-ready export (PRD §5, §14). Produces Xero's "Sales invoice"
// CSV import format today; lib/accounting/xero-api.ts is where a live Xero
// API sync plugs in later using the same mapping.

export interface XeroOrder {
  order_number: string;
  paid_at: string | null;
  created_at: string;
  currency: string;
  tax_rate: number;
  customer: { name: string; email: string };
  items: { line_no: number; product_name: string; quantity: number; line_total: number; config: { width_mm: number; height_mm: number; material: string } }[];
}

export const XERO_HEADERS = [
  '*ContactName', 'EmailAddress', '*InvoiceNumber', 'Reference', '*InvoiceDate', '*DueDate',
  'Description', '*Quantity', '*UnitAmount', '*AccountCode', '*TaxType', 'Currency',
];

function cell(v: string | number) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function day(iso: string) {
  return iso.slice(0, 10);
}

/**
 * One CSV row per order line. Amounts are tax-inclusive, so the tax type is
 * the inclusive one and Xero backs out the tax itself. UnitAmount is the line
 * total over quantity so setup fees are carried without rounding loss.
 */
export function toXeroCsv(orders: XeroOrder[], opts = { accountCode: '200', taxType: 'GST on Income' }): string {
  const rows = [XERO_HEADERS.join(',')];
  for (const o of orders) {
    const date = day(o.paid_at ?? o.created_at);
    for (const it of o.items) {
      rows.push([
        o.customer.name || o.customer.email,
        o.customer.email,
        o.order_number,
        `Line ${it.line_no}`,
        date,
        date,
        `${it.product_name} ${it.config.width_mm}×${it.config.height_mm} mm, ${it.config.material}`,
        1,
        (it.line_total / 100).toFixed(2),
        opts.accountCode,
        opts.taxType,
        o.currency,
      ].map(cell).join(','));
    }
  }
  return rows.join('\n') + '\n';
}
