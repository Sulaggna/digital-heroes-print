import { getDivisions, getProducts } from '@/lib/catalog';
import { fromPrice } from '@/lib/pricing';
import { ProductTile } from '@/components/ProductTile';
import { money } from '@/lib/money';
import Link from 'next/link';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Products' };

export default async function ProductsPage() {
  const [divisions, products] = await Promise.all([getDivisions(), getProducts()]);
  return (
    <div className="wrap py-12">
      <h1 className="text-4xl font-bold">Products</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">Each range is one product you configure: size, material, finish and quantity. Prices are per piece and include tax.</p>
      <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {divisions.map((d) => {
          const p = products.find((x) => x.division_id === d.id);
          return p ? <ProductTile key={d.id} href={`/products/${p.slug}`} division={d.slug} name={d.name} tagline={d.tagline} from={fromPrice(p.config, p.pricing)} /> : null;
        })}
      </div>
      <div className="mt-16 overflow-x-auto">
        <h2 className="mb-4 text-2xl font-bold">Compare at a glance</h2>
        <table className="table panel">
          <thead><tr><th>Product</th><th>Sizes (mm)</th><th>Materials</th><th>Minimum</th><th>From</th><th>Entry-list merge</th></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/products/${p.slug}`} className="font-medium hover:text-magenta">{p.name}</Link></td>
                <td>{p.config.sizes.min_w}×{p.config.sizes.min_h} to {p.config.sizes.max_w}×{p.config.sizes.max_h}</td>
                <td>{p.config.materials.map((m) => m.label).join(', ')}</td>
                <td>{p.config.quantity.min}</td>
                <td>{money(fromPrice(p.config, p.pricing))}</td>
                <td>{p.supports_csv ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
