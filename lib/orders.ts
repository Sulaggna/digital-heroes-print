import 'server-only';
// Order service: every state change in one place. Called by API routes after
// they have authenticated the caller. Uses the service-role client because
// customers have no write access to orders under RLS.

import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from './supabase/server';
import { HttpError, type SessionProfile } from './auth';
import { effectiveTiers, orderTotals, quote } from './pricing';
import { designDocumentSchema, documentIssues } from './design';
import { transitionBlocker } from './pipeline';
import { sendEmail } from './email';
import { generateItemFiles, loadCsvRows, storeProofPreview } from './print/engine';
import type { Design, DesignDocument, ItemConfig, Order, OrderItem, OrderStatus, Product, Proof, VolumeTier } from './types';

type Admin = SupabaseClient;

async function settingsTax(admin: Admin) {
  const { data } = await admin.from('settings').select('value').eq('key', 'tax').maybeSingle();
  const v = (data?.value ?? { label: 'GST', rate: 18 }) as { label: string; rate: number };
  const { data: cur } = await admin.from('settings').select('value').eq('key', 'currency').maybeSingle();
  return { label: v.label, rate: Number(v.rate), currency: ((cur?.value as { code?: string })?.code ?? 'INR') };
}

async function productWithTiers(admin: Admin, productId: string) {
  const { data: product } = await admin.from('products').select('*, divisions(slug,name)').eq('id', productId).single();
  if (!product) throw new HttpError(400, 'Product not found.');
  const { data: tiers } = await admin.from('volume_tiers').select('product_id,min_qty,discount_pct');
  return { product: product as Product, tiers: effectiveTiers((tiers ?? []) as (VolumeTier & { product_id: string | null })[], productId) };
}

/** Server-side re-pricing and artwork checks for one design. */
export async function priceDesign(admin: Admin, design: Design, taxRate: number) {
  const { product, tiers } = await productWithTiers(admin, design.product_id);
  if (!product.active) throw new HttpError(400, `${product.name} is not available right now.`);
  const config: ItemConfig = { ...design.config };
  if (design.csv_path) {
    if (!product.supports_csv) throw new HttpError(400, `${product.name} does not support CSV merge.`);
    config.quantity = design.csv_rows ?? 0;
  }
  const q = quote({ config: product.config, pricing: product.pricing, tiers, item: config, taxRate });
  if (!q.ok) throw new HttpError(400, `${design.name}: ${Object.values(q.errors).join(' ')}`);
  if (design.source === 'designer') {
    const parsed = designDocumentSchema.safeParse(design.document);
    if (!parsed.success) throw new HttpError(400, `${design.name}: the artwork could not be read. Open it in the designer and save again.`);
    if (documentIssues(parsed.data).length) throw new HttpError(400, `${design.name}: some artwork is outside the printable area.`);
    if (Math.abs(parsed.data.width_mm - config.width_mm) > 0.01 || Math.abs(parsed.data.height_mm - config.height_mm) > 0.01) {
      throw new HttpError(400, `${design.name}: the artwork size does not match the chosen size. Open it in the designer and save again.`);
    }
  } else if (!design.upload_path) {
    throw new HttpError(400, `${design.name}: upload your artwork first.`);
  }
  return { product, config, q };
}

/** Checkout step 1: turn designs into an unpaid order (status "quote"). */
export async function createOrder(user: SessionProfile, designIds: string[], opts: { reorderOf?: string; note?: string } = {}) {
  const admin = supabaseAdmin();
  if (!designIds.length) throw new HttpError(400, 'Your cart is empty.');
  const { data: designs } = await admin.from('designs').select('*').in('id', designIds).eq('customer_id', user.id);
  if (!designs || designs.length !== designIds.length) throw new HttpError(400, 'Some items in your cart are no longer available.');
  const tax = await settingsTax(admin);

  const lines = [];
  for (const [i, d] of (designIds.map((id) => designs.find((x) => x.id === id)!) as Design[]).entries()) {
    const { product, config, q } = await priceDesign(admin, d, tax.rate);
    lines.push({
      line_no: i + 1,
      product_id: product.id,
      product_slug: product.slug,
      product_name: product.name,
      division_slug: product.divisions?.slug ?? '',
      design_id: d.id,
      config,
      document: d.document,
      source: d.source,
      upload_path: d.upload_path,
      upload_mime: d.upload_mime,
      csv_path: d.csv_path,
      csv_rows: d.csv_rows,
      quantity: config.quantity,
      unit_price: q.unit,
      discount_pct: q.discountPct,
      setup_fee: q.setupFee,
      line_total: q.total,
    });
  }
  const totals = orderTotals(lines.map((l) => l.line_total), tax.rate);
  const { data: order, error } = await admin
    .from('orders')
    .insert({
      customer_id: user.id,
      status: 'quote',
      currency: tax.currency,
      tax_label: tax.label,
      tax_rate: tax.rate,
      subtotal_ex_tax: totals.exTax,
      tax_total: totals.tax,
      total: totals.total,
      reorder_of: opts.reorderOf ?? null,
      customer_note: opts.note ?? null,
    })
    .select('*')
    .single();
  if (error || !order) throw new Error(`Could not create order: ${error?.message}`);
  const { error: itemsError } = await admin.from('order_items').insert(lines.map((l) => ({ ...l, order_id: order.id })));
  if (itemsError) {
    await admin.from('orders').delete().eq('id', order.id);
    throw new Error(`Could not create order lines: ${itemsError.message}`);
  }
  await admin.from('order_events').insert({ order_id: order.id, actor_id: user.id, from_status: null, to_status: 'quote', note: opts.reorderOf ? 'Reorder created' : 'Checkout started' });
  return order as Order;
}

async function loadOrder(admin: Admin, orderId: string) {
  const { data: order } = await admin.from('orders').select('*').eq('id', orderId).single();
  if (!order) throw new HttpError(404, 'Order not found.');
  const { data: items } = await admin.from('order_items').select('*').eq('order_id', orderId).order('line_no');
  const { data: customer } = await admin.from('profiles').select('email,full_name').eq('id', order.customer_id).single();
  return { order: order as Order, items: (items ?? []) as OrderItem[], customer: customer as { email: string; full_name: string | null } };
}

async function specFor(admin: Admin, productId: string) {
  const { data } = await admin.from('products').select('print_spec').eq('id', productId).single();
  return data!.print_spec as Product['print_spec'];
}

async function setStatus(admin: Admin, order: Order, to: OrderStatus, actorId: string | null, note?: string) {
  if (order.status === to) return;
  const patch: Record<string, unknown> = { status: to };
  if (to === 'completed') patch.completed_at = new Date().toISOString();
  await admin.from('orders').update(patch).eq('id', order.id);
  await admin.from('order_events').insert({ order_id: order.id, actor_id: actorId, from_status: order.status, to_status: to, note: note ?? null });
  order.status = to;
}

/**
 * Payment confirmed (Stripe webhook, Stripe return page, or test mode).
 * Idempotent: a second call for a paid order does nothing.
 */
export async function markPaid(orderId: string, ref: { provider: 'stripe' | 'razorpay' | 'test'; sessionId?: string; paymentIntent?: string; gatewayOrderId?: string; gatewayPaymentId?: string }) {
  const admin = supabaseAdmin();
  const { order, items, customer } = await loadOrder(admin, orderId);
  if (order.payment_status === 'paid') return order;
  const { data: updated } = await admin
    .from('orders')
    .update({
      payment_status: 'paid',
      paid_at: new Date().toISOString(),
      stripe_session_id: ref.sessionId ?? null,
      stripe_payment_intent: ref.paymentIntent ?? null,
      payment_ref: ref.provider,
      // Gateway columns come from migration 002; only Razorpay payments write them.
      ...(ref.provider === 'razorpay' ? { gateway: 'razorpay', gateway_order_id: ref.gatewayOrderId ?? null, gateway_payment_id: ref.gatewayPaymentId ?? null } : {}),
    })
    .eq('id', orderId)
    .eq('payment_status', 'unpaid') // guards against a race between webhook and return page
    .select('*')
    .maybeSingle();
  if (!updated) return order;
  Object.assign(order, updated);
  await setStatus(admin, order, 'order', null, ref.provider === 'test' ? 'Paid (test mode)' : ref.provider === 'razorpay' ? `Paid via Razorpay (${ref.gatewayPaymentId})` : 'Paid via Stripe');

  // Clear the purchased designs from the cart.
  const designIds = items.map((i) => i.design_id).filter(Boolean) as string[];
  if (designIds.length) await admin.from('cart_items').delete().eq('customer_id', order.customer_id).in('design_id', designIds);

  await sendEmail({
    to: customer.email,
    subject: `Order ${order.order_number} confirmed`,
    template: 'order_paid',
    orderId,
    lines: [`Thanks${customer.full_name ? `, ${customer.full_name}` : ''}. We have your payment and your artwork.`, 'Your proof will be ready to review in a moment.'],
    cta: { label: 'View your order', path: `/dashboard/orders/${orderId}` },
  });

  // Issue proof v1 for every line. Reorders carry their earlier approval.
  for (const item of items) {
    await issueProof(item.id, { document: item.document, upload_path: item.upload_path, upload_mime: item.upload_mime }, null, order.reorder_of ? 'Reorder of previously approved artwork' : 'Proof generated from your artwork', { autoApprove: Boolean(order.reorder_of), quiet: true });
  }
  const { order: fresh } = await loadOrder(admin, orderId);
  if (fresh.status === 'proof') {
    await sendEmail({ to: customer.email, subject: `Your proof for ${order.order_number} is ready`, template: 'proof_ready', orderId, lines: ['Check every detail, then approve it or ask for changes. Printing starts only after you approve.'], cta: { label: 'Review your proof', path: `/dashboard/orders/${orderId}` } });
  }
  return fresh;
}

/** Create the next proof version for a line; supersedes any pending one. */
export async function issueProof(
  itemId: string,
  artwork: { document: DesignDocument | null; upload_path: string | null; upload_mime: string | null },
  actor: SessionProfile | null,
  note: string,
  opts: { autoApprove?: boolean; quiet?: boolean } = {},
) {
  const admin = supabaseAdmin();
  const { data: item } = await admin.from('order_items').select('*').eq('id', itemId).single();
  if (!item) throw new HttpError(404, 'Order line not found.');
  const { order, customer } = await loadOrder(admin, item.order_id);
  if (order.payment_status !== 'paid') throw new HttpError(400, 'Proofs are issued once the order is paid.');
  if (['production', 'completed', 'cancelled'].includes(order.status) && !opts.autoApprove) {
    throw new HttpError(400, 'This order is already in production.');
  }
  if (artwork.document) {
    const parsed = designDocumentSchema.safeParse(artwork.document);
    if (!parsed.success) throw new HttpError(400, 'The artwork could not be read.');
    if (documentIssues(parsed.data).length) throw new HttpError(400, 'Some artwork is outside the printable area.');
  }

  const { data: last } = await admin.from('proofs').select('id,version,status').eq('order_item_id', itemId).order('version', { ascending: false }).limit(1).maybeSingle();
  const version = (last?.version ?? 0) + 1;
  if (last && last.status === 'pending') {
    await admin.from('proofs').update({ status: 'superseded' }).eq('id', last.id);
    await admin.from('proof_events').insert({ proof_id: last.id, order_id: order.id, actor_id: actor?.id ?? null, actor_role: actor?.role ?? null, action: 'superseded', note: `Replaced by v${version}` });
  }

  const spec = await specFor(admin, item.product_id);
  const rows = await loadCsvRows(admin, item.csv_path, artwork.document);
  const preview_path = await storeProofPreview(admin, order, item as OrderItem, { version, ...artwork }, spec, rows);
  const now = new Date().toISOString();
  const { data: proof, error } = await admin
    .from('proofs')
    .insert({
      order_id: order.id,
      order_item_id: itemId,
      version,
      document: artwork.document,
      upload_path: artwork.upload_path,
      upload_mime: artwork.upload_mime,
      preview_path,
      status: opts.autoApprove ? 'approved' : 'pending',
      issued_by: actor?.id ?? null,
      issued_note: note,
      decided_by: opts.autoApprove ? order.customer_id : null,
      decided_at: opts.autoApprove ? now : null,
      decision_note: opts.autoApprove ? 'Approved at reorder' : null,
    })
    .select('*')
    .single();
  if (error || !proof) throw new Error(`Could not create proof: ${error?.message}`);
  await admin.from('proof_events').insert({ proof_id: proof.id, order_id: order.id, actor_id: actor?.id ?? null, actor_role: actor?.role ?? null, action: 'issued', note });
  // Keep the line's artwork in step with the latest proof.
  await admin.from('order_items').update({ document: artwork.document, upload_path: artwork.upload_path, upload_mime: artwork.upload_mime, files_ready: false }).eq('id', itemId);

  if (opts.autoApprove) {
    await admin.from('proof_events').insert({ proof_id: proof.id, order_id: order.id, actor_id: order.customer_id, actor_role: 'customer', action: 'approved', note: 'Approved at reorder' });
    await afterApproval(admin, order.id, null);
  } else {
    await setStatus(admin, order, 'proof', actor?.id ?? null, `Proof v${version} issued for line ${item.line_no}`);
    if (!opts.quiet) {
      await sendEmail({ to: customer.email, subject: `New proof (v${version}) for ${order.order_number}`, template: 'proof_ready', orderId: order.id, lines: [note || 'A new proof is ready for you to review.'], cta: { label: 'Review your proof', path: `/dashboard/orders/${order.id}` } });
    }
  }
  return proof as Proof;
}

/** Customer approves or requests changes on a pending proof. */
export async function decideProof(user: SessionProfile, proofId: string, decision: 'approved' | 'changes_requested', note: string | null) {
  const admin = supabaseAdmin();
  const { data: proof } = await admin.from('proofs').select('*').eq('id', proofId).single();
  if (!proof) throw new HttpError(404, 'Proof not found.');
  const { order, customer } = await loadOrder(admin, proof.order_id);
  if (order.customer_id !== user.id) throw new HttpError(403, 'This proof belongs to another account.');
  if (proof.status !== 'pending') throw new HttpError(409, `Proof v${proof.version} has already been ${proof.status.replace('_', ' ')}.`);
  if (decision === 'changes_requested' && !note?.trim()) throw new HttpError(400, 'Tell us what to change.');

  await admin.from('proofs').update({ status: decision, decided_by: user.id, decided_at: new Date().toISOString(), decision_note: note }).eq('id', proofId);
  await admin.from('proof_events').insert({ proof_id: proofId, order_id: order.id, actor_id: user.id, actor_role: 'customer', action: decision, note });

  if (decision === 'changes_requested') {
    await setStatus(admin, order, 'artwork', user.id, `Changes requested on v${proof.version}`);
    const { data: admins } = await admin.from('profiles').select('email').eq('role', 'admin');
    for (const a of admins ?? []) {
      await sendEmail({ to: a.email, subject: `${order.order_number}: changes requested on proof v${proof.version}`, template: 'changes_requested', orderId: order.id, lines: [`${customer.email} wrote: ${note}`], cta: { label: 'Open job', path: `/admin/jobs/${order.id}` } });
    }
    return;
  }
  await afterApproval(admin, order.id, user.id);
}

/** When every line has an approved proof: unlock print files and move to production. */
async function afterApproval(admin: Admin, orderId: string, actorId: string | null) {
  const { order, items, customer } = await loadOrder(admin, orderId);
  const approved = await latestApproved(admin, orderId);
  if (items.some((i) => !approved.get(i.id))) return; // other lines still waiting
  await generateOrderFiles(orderId);
  await setStatus(admin, order, 'production', actorId, 'All proofs approved; print files unlocked');
  await sendEmail({ to: customer.email, subject: `${order.order_number} is in production`, template: 'proof_approved', orderId, lines: ['Thanks for approving your proof. Your job is now with the production team.'], cta: { label: 'Track your order', path: `/dashboard/orders/${orderId}` } });
}

export async function latestApproved(admin: Admin, orderId: string) {
  const { data } = await admin.from('proofs').select('*').eq('order_id', orderId).eq('status', 'approved').order('version', { ascending: false });
  const map = new Map<string, Proof>();
  for (const p of (data ?? []) as Proof[]) if (!map.has(p.order_item_id)) map.set(p.order_item_id, p);
  return map;
}

/** Approval gate (PRD §8): print files are only generated from approved proofs. */
export async function generateOrderFiles(orderId: string) {
  const admin = supabaseAdmin();
  const { order, items } = await loadOrder(admin, orderId);
  if (order.payment_status !== 'paid') throw new HttpError(400, 'The order has not been paid.');
  const approved = await latestApproved(admin, orderId);
  const missing = items.filter((i) => !approved.get(i.id));
  if (missing.length) throw new HttpError(409, `Line ${missing.map((m) => m.line_no).join(', ')} has no approved proof yet.`);
  const warnings: string[] = [];
  let count = 0;
  for (const item of items) {
    const spec = await specFor(admin, item.product_id);
    const r = await generateItemFiles(admin, order, item, approved.get(item.id)!, spec);
    count += r.count;
    warnings.push(...r.warnings.map((w) => `Line ${item.line_no}: ${w}`));
  }
  return { count, warnings };
}

/** Admin moves a job through the pipeline. */
export async function moveOrder(actor: SessionProfile, orderId: string, to: OrderStatus, note?: string) {
  const admin = supabaseAdmin();
  const { order, items, customer } = await loadOrder(admin, orderId);
  const approved = await latestApproved(admin, orderId);
  const blocker = transitionBlocker(order.status, to, {
    paid: order.payment_status === 'paid',
    allApproved: items.every((i) => approved.get(i.id)),
    filesReady: items.every((i) => i.files_ready),
  });
  if (blocker) throw new HttpError(409, blocker);
  await setStatus(admin, order, to, actor.id, note);
  if (to === 'completed') {
    await sendEmail({ to: customer.email, subject: `${order.order_number} is complete`, template: 'order_completed', orderId, lines: ['Your order is finished and on its way. Your artwork is saved, so you can reorder in one click.'], cta: { label: 'Reorder later', path: `/dashboard/orders/${orderId}` } });
  } else {
    await sendEmail({ to: customer.email, subject: `${order.order_number}: ${to}`, template: 'status_update', orderId, lines: [`Your order moved to ${to}.`, note ?? ''].filter(Boolean), cta: { label: 'View order', path: `/dashboard/orders/${orderId}` } });
  }
}

/**
 * One-click reorder: copies each line's latest approved artwork into fresh
 * designs and creates a new unpaid order at today's prices.
 */
export async function reorder(user: SessionProfile, orderId: string) {
  const admin = supabaseAdmin();
  const { order, items } = await loadOrder(admin, orderId);
  if (order.customer_id !== user.id) throw new HttpError(403, 'This order belongs to another account.');
  const approved = await latestApproved(admin, orderId);
  if (items.some((i) => !approved.get(i.id))) throw new HttpError(409, 'Only orders with approved artwork can be reordered.');
  const designIds: string[] = [];
  for (const item of items) {
    const p = approved.get(item.id)!;
    const { data: d, error } = await admin
      .from('designs')
      .insert({
        customer_id: user.id,
        product_id: item.product_id,
        name: `${item.product_name} (reorder of ${order.order_number})`,
        config: item.config,
        document: p.document,
        source: p.document ? 'designer' : 'upload',
        upload_path: p.upload_path,
        upload_mime: p.upload_mime,
        csv_path: item.csv_path,
        csv_rows: item.csv_rows,
        is_saved: false,
      })
      .select('id')
      .single();
    if (error || !d) throw new Error(`Could not copy artwork: ${error?.message}`);
    designIds.push(d.id);
  }
  return createOrder(user, designIds, { reorderOf: order.id });
}
