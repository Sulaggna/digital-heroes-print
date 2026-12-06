import { notFound, redirect } from 'next/navigation';
import { getProductBundle, getSettings } from '@/lib/catalog';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { Designer } from '@/components/designer/Designer';
import { defaultItem } from '@/lib/item';
import type { Design, ItemConfig, OrderItem, Proof } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Designer' };

export default async function DesignPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string>> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await requireRole('any', `/design/${slug}`);
  const bundle = await getProductBundle(slug);
  if (!bundle || !bundle.product.active) notFound();
  const { product, templates, tiers } = bundle;
  const settings = await getSettings();
  const supabase = await supabaseServer();

  let config: ItemConfig = { ...defaultItem(product.config) };
  if (sp.w && sp.h) config = { ...config, width_mm: Number(sp.w), height_mm: Number(sp.h) };
  if (sp.m && product.config.materials.some((m) => m.key === sp.m)) config.material = sp.m;
  if (sp.f && product.config.finishes.some((m) => m.key === sp.f)) config.finish = sp.f;
  if (sp.o === 'landscape' || sp.o === 'portrait') config.orientation = sp.o;
  if (sp.q) config.quantity = Math.floor(Number(sp.q)) || config.quantity;

  let existing = null;
  if (sp.design) {
    const { data: d } = await supabase.from('designs').select('*').eq('id', sp.design).maybeSingle<Design>();
    if (!d || d.product_id !== product.id) notFound();
    config = d.config;
    let csvText: string | null = null;
    if (d.csv_path) {
      const { data } = await supabase.storage.from('artwork').download(d.csv_path);
      csvText = data ? await data.text() : null;
    }
    existing = {
      id: d.id, name: d.name, templateId: d.template_id, document: d.document,
      upload: d.upload_path ? { path: d.upload_path, mime: d.upload_mime ?? 'application/pdf', name: d.upload_path.split('/').pop()! } : null,
      csv: d.csv_path && csvText ? { path: d.csv_path, text: csvText } : null,
    };
  }

  let revise = null;
  if (sp.revise) {
    const { data: item } = await supabase.from('order_items').select('*, orders!inner(id,order_number,customer_id,status)').eq('id', sp.revise).maybeSingle();
    const order = item?.orders as { id: string; order_number: string; customer_id: string; status: string } | undefined;
    if (!item || !order || order.customer_id !== user.id) notFound();
    if (!['proof', 'artwork'].includes(order.status)) redirect(`/dashboard/orders/${order.id}`);
    const { data: last } = await supabase.from('proofs').select('*').eq('order_item_id', item.id).order('version', { ascending: false }).limit(1).maybeSingle<Proof>();
    const it = item as OrderItem;
    config = it.config;
    existing = {
      id: null, name: it.product_name, templateId: null, document: last?.document ?? it.document,
      upload: (last?.upload_path ?? it.upload_path) ? { path: (last?.upload_path ?? it.upload_path)!, mime: (last?.upload_mime ?? it.upload_mime) ?? 'application/pdf', name: 'Current artwork' } : null,
      csv: null,
    };
    revise = { orderItemId: it.id, orderId: order.id, orderNumber: order.order_number, note: last?.decision_note ?? null };
  }

  return (
    <div className="wrap py-8">
      <div className="mb-6">
        <p className="text-sm text-ink-soft">{product.divisions?.name}</p>
        <h1 className="text-3xl font-bold">{revise ? `Revise artwork for ${revise.orderNumber}` : `Design your ${product.name.toLowerCase()}`}</h1>
      </div>
      <Designer
        userId={user.id}
        product={{ id: product.id, slug: product.slug, name: product.name, config: product.config, pricing: product.pricing, print_spec: product.print_spec, supports_csv: product.supports_csv }}
        templates={templates}
        tiers={tiers}
        taxRate={settings.tax.rate}
        taxLabel={settings.tax.label}
        initialConfig={config}
        initialMode={sp.mode === 'upload' ? 'upload' : 'design'}
        existing={existing}
        revise={revise}
      />
    </div>
  );
}
