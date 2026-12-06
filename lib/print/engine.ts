import 'server-only';
// Storage-facing side of the print engine: loads artwork from Supabase
// Storage, calls the pure builders, and writes results back.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { DesignDocument, Order, OrderItem, PrintSpec, Proof } from '../types';
import { parseCsv } from '../csv';
import { applyValues, placeholderKeys } from '../design';
import { buildItemFiles, imageUris, renderProofPng, uploadDocument } from './build';
import { orderDir } from './naming';

const RASTER = ['image/png', 'image/jpeg', 'image/svg+xml'];

export async function download(admin: SupabaseClient, bucket: string, path: string): Promise<Buffer> {
  const { data, error } = await admin.storage.from(bucket).download(path);
  if (error || !data) throw new Error(`Could not read ${bucket}/${path}: ${error?.message ?? 'missing'}`);
  return Buffer.from(await data.arrayBuffer());
}

export async function loadImages(admin: SupabaseClient, doc: DesignDocument | null) {
  const images: Record<string, { bytes: Buffer; mime: string }> = {};
  for (const el of doc?.elements ?? []) {
    if (el.type === 'image' && !images[el.src]) images[el.src] = { bytes: await download(admin, 'artwork', el.src), mime: el.mime };
  }
  return images;
}

export async function loadCsvRows(admin: SupabaseClient, csvPath: string | null, doc: DesignDocument | null) {
  if (!csvPath) return null;
  const text = (await download(admin, 'artwork', csvPath)).toString('utf8');
  const report = parseCsv(text, placeholderKeys(doc));
  if (report.errors.length) throw new Error(`CSV problem: ${report.errors.join(' ')}`);
  return report.rows;
}

/**
 * Render the watermarked proof preview for one proof version.
 * Uses the same SVG renderer as the print files.
 */
export async function storeProofPreview(admin: SupabaseClient, order: Pick<Order, 'order_number'>, item: OrderItem, proof: Pick<Proof, 'version' | 'document' | 'upload_path' | 'upload_mime'>, spec: PrintSpec, rows: Record<string, string>[] | null) {
  let png: Buffer | null = null;
  if (proof.document) {
    // For variable-data jobs the proof shows the first CSV row.
    const doc = rows?.length ? applyValues(proof.document, rows[0]) : proof.document;
    const images = imageUris(await loadImages(admin, doc));
    png = renderProofPng(doc, images, proof.version, spec.corner_radius_mm);
  } else if (proof.upload_path && proof.upload_mime && RASTER.includes(proof.upload_mime)) {
    const bytes = await download(admin, 'artwork', proof.upload_path);
    const doc = uploadDocument('upload', proof.upload_mime, item.config.width_mm, item.config.height_mm, spec);
    png = renderProofPng(doc, imageUris({ upload: { bytes, mime: proof.upload_mime } }), proof.version, spec.corner_radius_mm);
  }
  if (!png) return null; // PDF/AI uploads: the customer reviews the original file
  const path = `${order.order_number}/L${item.line_no}-proof-v${proof.version}.png`;
  const { error } = await admin.storage.from('proofs').upload(path, png, { contentType: 'image/png', upsert: true });
  if (error) throw new Error(`Could not store proof preview: ${error.message}`);
  return path;
}

/** Generate and store production files for one line from its APPROVED proof. */
export async function generateItemFiles(admin: SupabaseClient, order: Pick<Order, 'id' | 'order_number' | 'paid_at' | 'created_at'>, item: OrderItem, proof: Proof, spec: PrintSpec) {
  const date = new Date(order.paid_at ?? order.created_at);
  const document = proof.document;
  const upload = !document && proof.upload_path
    ? { bytes: await download(admin, 'artwork', proof.upload_path), mime: proof.upload_mime ?? 'application/pdf', widthMm: item.config.width_mm, heightMm: item.config.height_mm }
    : null;
  const rows = await loadCsvRows(admin, item.csv_path, document);
  const { files, warnings } = await buildItemFiles({
    orderNumber: order.order_number,
    productType: item.product_slug,
    date,
    line: item.line_no,
    spec,
    document,
    upload,
    rows,
    images: await loadImages(admin, document),
  });

  // Replace any earlier output for this line.
  const { data: old } = await admin.from('production_files').select('path').eq('order_item_id', item.id);
  if (old?.length) await admin.storage.from('production').remove(old.map((o) => o.path));
  await admin.from('production_files').delete().eq('order_item_id', item.id);

  // Upload in parallel batches: a 1,000-row CSV job produces 1,000+ files.
  const records: Record<string, unknown>[] = [];
  const BATCH = 8;
  for (let i = 0; i < files.length; i += BATCH) {
    await Promise.all(files.slice(i, i + BATCH).map(async (f) => {
      const path = `${orderDir(order.order_number)}/${f.name}`; // OrderID_ProductType_Date_Output
      const { error } = await admin.storage.from('production').upload(path, f.bytes, { contentType: f.contentType, upsert: true });
      if (error) throw new Error(`Upload failed for ${path}: ${error.message}`);
      records.push({ order_id: order.id, order_item_id: item.id, proof_id: proof.id, kind: f.kind, path, bytes: f.bytes.length, row_index: f.rowIndex ?? null });
    }));
  }
  for (let i = 0; i < records.length; i += 500) {
    const { error } = await admin.from('production_files').insert(records.slice(i, i + 500));
    if (error) throw new Error(`Could not record production files: ${error.message}`);
  }
  await admin.from('order_items').update({ files_ready: true }).eq('id', item.id);
  return { count: records.length, warnings };
}
