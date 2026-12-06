import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { ProductEditor, TemplateEditor, TiersEditor } from '@/components/admin/ProductEditor';
import type { Product, Template, VolumeTier } from '@/lib/types';

export const metadata = { title: 'Edit product' };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data: product } = await supabase.from('products').select('*, divisions(name,slug)').eq('id', id).maybeSingle<Product>();
  if (!product) notFound();
  const [{ data: templates }, { data: tiers }] = await Promise.all([
    supabase.from('templates').select('*').eq('product_id', id).order('sort'),
    supabase.from('volume_tiers').select('*').eq('product_id', id).order('min_qty'),
  ]);
  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/products" className="text-sm text-ink-soft hover:text-ink">All products</Link>
        <h1 className="text-3xl font-bold">{product.name}</h1>
        <p className="text-sm text-ink-soft">{product.divisions?.name}. <Link className="text-magenta" href={`/products/${product.slug}`}>View in shop</Link></p>
      </div>
      <ProductEditor product={product} />
      <TiersEditor productId={product.id} tiers={(tiers ?? []) as VolumeTier[]} label="Volume discounts for this product (override global)" />
      <section className="space-y-3">
        <h2 className="text-xl font-bold">Templates</h2>
        {((templates ?? []) as Template[]).map((t) => <TemplateEditor key={t.id} template={t} />)}
      </section>
    </div>
  );
}
