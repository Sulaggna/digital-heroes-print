import { notFound } from 'next/navigation';
import { getProductBundle, getSettings } from '@/lib/catalog';
import { getGallery } from '@/lib/gallery';
import { PriceCalculator } from '@/components/PriceCalculator';
import { ProductGlyph } from '@/components/ProductGlyph';
import { GalleryGrid } from '@/components/GalleryGrid';
import type { ItemConfig } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const b = await getProductBundle((await params).slug);
  return { title: b?.product.name ?? 'Product' };
}

export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string>> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const bundle = await getProductBundle(slug);
  if (!bundle || !bundle.product.active) notFound();
  const { product, tiers } = bundle;
  const settings = await getSettings();
  const gallery = product.divisions ? await getGallery(product.divisions.slug, 4) : [];
  const initial: Partial<ItemConfig> = {};
  if (sp.w && sp.h) { initial.width_mm = Number(sp.w); initial.height_mm = Number(sp.h); }
  if (sp.m) initial.material = sp.m;
  if (sp.f) initial.finish = sp.f;
  if (sp.q) initial.quantity = Number(sp.q);
  if (sp.o === 'landscape' || sp.o === 'portrait') initial.orientation = sp.o;

  return (
    <div className="wrap py-10">
      <p className="text-sm text-ink-soft">{product.divisions?.name}</p>
      <div className="mt-1 grid gap-6 lg:grid-cols-[1fr_200px] lg:items-start">
        <div>
          <h1 className="text-4xl font-bold">{product.name}</h1>
          <p className="mt-3 max-w-2xl text-ink-soft">{product.description}</p>
        </div>
        <ProductGlyph division={product.divisions?.slug ?? ''} className="hidden h-36 w-full lg:block" />
      </div>
      <section className="mt-10" aria-label="Configure and price">
        <PriceCalculator product={{ slug: product.slug, name: product.name, config: product.config, pricing: product.pricing, supports_csv: product.supports_csv }} tiers={tiers} taxRate={settings.tax.rate} taxLabel={settings.tax.label} initial={initial} />
      </section>
      <section className="mt-14 grid gap-8 lg:grid-cols-2">
        <div className="panel p-6">
          <h2 className="text-xl font-bold">Volume pricing</h2>
          <p className="mt-1 text-sm text-ink-soft">Applied automatically to the whole quantity.</p>
          <table className="table mt-4">
            <thead><tr><th>Quantity</th><th>Discount</th></tr></thead>
            <tbody>
              {tiers.length ? tiers.sort((a, b) => a.min_qty - b.min_qty).map((t) => <tr key={t.min_qty}><td>{t.min_qty.toLocaleString('en-IN')}+</td><td>{t.discount_pct}% off each</td></tr>) : <tr><td colSpan={2}>No volume tiers.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="panel p-6">
          <h2 className="text-xl font-bold">Print specification</h2>
          <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-ink-soft">Bleed</dt><dd>{product.print_spec.bleed_mm} mm each side</dd>
            <dt className="text-ink-soft">Safe area</dt><dd>{product.print_spec.safe_mm} mm inside the edge</dd>
            <dt className="text-ink-soft">Output resolution</dt><dd>{product.print_spec.dpi} dpi</dd>
            <dt className="text-ink-soft">Artwork uploads</dt><dd>PDF, SVG, AI or PNG</dd>
            <dt className="text-ink-soft">Entry-list merge</dt><dd>{product.supports_csv ? 'Yes, CSV' : 'Not for this product'}</dd>
          </dl>
        </div>
      </section>
      {gallery.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-6 text-2xl font-bold">Made in this range</h2>
          <GalleryGrid items={gallery} />
        </section>
      )}
    </div>
  );
}
