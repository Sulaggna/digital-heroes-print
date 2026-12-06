import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { fromPrice } from '@/lib/pricing';
import { money } from '@/lib/money';
import { NewProduct, TiersEditor } from '@/components/admin/ProductEditor';
import type { Product, VolumeTier } from '@/lib/types';

export const metadata = { title: 'Products' };

export default async function AdminProducts() {
  const supabase = await supabaseServer();
  const [{ data: products }, { data: divisions }, { data: tiers }] = await Promise.all([
    supabase.from('products').select('*, divisions(name,slug), templates(id)').order('sort'),
    supabase.from('divisions').select('id,name').order('sort'),
    supabase.from('volume_tiers').select('*').is('product_id', null).order('min_qty'),
  ]);
  const list = (products ?? []) as (Product & { templates: { id: string }[] })[];
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold">Products &amp; templates</h1>
      <div className="overflow-x-auto">
        <table className="table panel">
          <thead><tr><th>Product</th><th>Range</th><th>From</th><th>Templates</th><th>CSV</th><th>Status</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/admin/products/${p.id}`} className="font-medium hover:text-magenta">{p.name}</Link><span className="block text-xs text-ink-faint">/{p.slug}</span></td>
                <td>{p.divisions?.name}</td>
                <td>{money(fromPrice(p.config, p.pricing))}</td>
                <td>{p.templates.length}</td>
                <td>{p.supports_csv ? 'Yes' : 'No'}</td>
                <td>{p.active ? <span className="text-ok">On sale</span> : <span className="text-ink-faint">Hidden</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section>
        <h2 className="mb-3 text-xl font-bold">Add a product</h2>
        <NewProduct products={list.map((p) => ({ id: p.id, name: p.name }))} divisions={divisions ?? []} />
      </section>
      <TiersEditor productId={null} tiers={(tiers ?? []) as VolumeTier[]} label="Global volume discounts" />
    </div>
  );
}
