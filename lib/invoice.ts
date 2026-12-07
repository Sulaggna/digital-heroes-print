import 'server-only';
import path from 'node:path';
import { PDFDocument, ensureStdFonts } from './print/pdfkit';
import type { Order, OrderItem } from './types';
import type { Settings } from './catalog';
import { formatDate, formatMoney } from './money';
import { FONT_DIR } from './print/fonts-server';

/** Tax invoice / receipt PDF for a paid order. Prices are tax-inclusive. */
export function invoicePdf(order: Order, items: OrderItem[], customer: { email: string; full_name: string | null; company: string | null }, settings: Settings): Promise<Buffer> {
  ensureStdFonts();
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `Invoice ${order.order_number}` } });
  doc.registerFont('body', path.join(FONT_DIR, 'FiraSans-Regular.ttf'));
  doc.registerFont('bold', path.join(FONT_DIR, 'FiraSans-Bold.ttf'));
  doc.registerFont('head', path.join(FONT_DIR, 'Poppins-Bold.ttf'));
  const m = (v: number) => formatMoney(v, order.currency, settings.currency.locale);
  const ink = '#23272E';
  const soft = '#7B828D';

  doc.rect(0, 0, doc.page.width, 8).fill('#E6007E');
  doc.fillColor(ink).font('head').fontSize(20).text(settings.business.name, 48, 40);
  doc.font('body').fontSize(9).fillColor(soft).text(settings.business.address).text(`${settings.tax.label} no. ${settings.business.tax_id}`).text(settings.business.email);

  doc.font('head').fontSize(14).fillColor(ink).text(order.payment_status === 'paid' ? 'Tax invoice' : 'Quotation', 350, 40, { width: 197, align: 'right' });
  doc.font('body').fontSize(9).fillColor(soft)
    .text(`Invoice ${order.order_number}`, 350, 62, { width: 197, align: 'right' })
    .text(`Date ${formatDate(order.paid_at ?? order.created_at)}`, { width: 197, align: 'right' })
    .text(order.payment_status === 'paid' ? 'Paid in full' : 'Not paid', { width: 197, align: 'right' });
  if (order.payment_status === 'paid' && order.gateway_payment_id) doc.text(`Payment ref ${order.gateway_payment_id}`, { width: 197, align: 'right' });

  doc.moveDown(3);
  const y0 = 140;
  doc.font('bold').fontSize(10).fillColor(ink).text('Billed to', 48, y0);
  doc.font('body').fontSize(10).text(customer.full_name || customer.email).text(customer.company ?? '').text(customer.email);

  // Table
  let y = 220;
  const cols = [48, 300, 360, 440];
  doc.font('bold').fontSize(9).fillColor(soft);
  doc.text('Item', cols[0], y).text('Qty', cols[1], y, { width: 50, align: 'right' }).text('Unit', cols[2], y, { width: 70, align: 'right' }).text('Amount', cols[3], y, { width: 107, align: 'right' });
  y += 16;
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#D3D5CF').stroke();
  y += 8;
  doc.font('body').fontSize(9).fillColor(ink);
  for (const it of items) {
    const desc = `${it.product_name}\n${it.config.width_mm} × ${it.config.height_mm} mm, ${it.config.material}, ${it.config.finish}${it.discount_pct ? `\nVolume discount ${it.discount_pct}%` : ''}${it.setup_fee ? `\nSetup ${m(it.setup_fee)}` : ''}`;
    const h = doc.heightOfString(desc, { width: 240 });
    doc.text(desc, cols[0], y, { width: 240 });
    doc.text(String(it.quantity), cols[1], y, { width: 50, align: 'right' });
    doc.text(m(it.unit_price), cols[2], y, { width: 70, align: 'right' });
    doc.text(m(it.line_total), cols[3], y, { width: 107, align: 'right' });
    y += Math.max(h, 12) + 10;
    if (y > 700) { doc.addPage(); y = 60; }
  }
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#D3D5CF').stroke();
  y += 10;
  const row = (label: string, value: string, bold = false) => {
    doc.font(bold ? 'bold' : 'body').fontSize(bold ? 11 : 9).fillColor(ink);
    doc.text(label, 300, y, { width: 140, align: 'right' }).text(value, cols[3], y, { width: 107, align: 'right' });
    y += bold ? 18 : 14;
  };
  row('Total excluding tax', m(order.subtotal_ex_tax));
  row(`${order.tax_label} ${Number(order.tax_rate)}% (included)`, m(order.tax_total));
  row('Total', m(order.total), true);

  doc.font('body').fontSize(8).fillColor(soft).text('All prices include tax. Thank you for printing with us.', 48, 780, { width: 499, align: 'center' });

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}
