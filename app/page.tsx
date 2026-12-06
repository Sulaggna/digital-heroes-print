import Link from 'next/link';
import { getDivisions, getProducts, getSettings } from '@/lib/catalog';
import { supabaseServer } from '@/lib/supabase/server';
import { effectiveTiers, fromPrice } from '@/lib/pricing';
import { getGallery } from '@/lib/gallery';
import { isConfigured } from '@/lib/env';
import { ProductTile } from '@/components/ProductTile';
import { QuickQuote } from '@/components/QuickQuote';
import { GalleryGrid } from '@/components/GalleryGrid';
import { SetupNotice } from '@/components/SetupNotice';
import type { VolumeTier } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function Home() {
  if (!isConfigured()) return <SetupNotice />;
  const supabase = await supabaseServer();
  const [divisions, products, settings, gallery, { data: tiers }] = await Promise.all([
    getDivisions(), getProducts(), getSettings(), getGallery(undefined, 4),
    supabase.from('volume_tiers').select('product_id,min_qty,discount_pct'),
  ]);
  const allTiers = (tiers ?? []) as (VolumeTier & { product_id: string | null })[];
  const calc = products.map((p) => ({
    product: { slug: p.slug, name: p.name, config: p.config, pricing: p.pricing, supports_csv: p.supports_csv },
    tiers: effectiveTiers(allTiers, p.id),
  }));

  return (
    <>
      <section className="border-b border-plate-line bg-plate">
        <div className="wrap grid gap-10 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-16">
          <div>
            <h1 className="text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-[3.4rem]">Price it, design it, proof it. Then we print it.</h1>
            <p className="mt-5 max-w-lg text-lg text-ink-soft">
              Labels, race bibs, MTB boards, stamps, trophies and laser-cut work from one press room in Bengaluru.
              Every size is priced the moment you type it, and nothing is printed until you approve the proof.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/products" className="btn-primary px-5 py-3 text-base">Browse products</Link>
              <Link href="/gallery" className="btn-ghost px-5 py-3 text-base">See finished work</Link>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 text-sm">
              <div><dt className="text-ink-soft">Divisions</dt><dd className="font-head text-2xl font-bold">6</dd></div>
              <div><dt className="text-ink-soft">Volume pricing from</dt><dd className="font-head text-2xl font-bold">100</dd></div>
              <div><dt className="text-ink-soft">Proof before print</dt><dd className="font-head text-2xl font-bold">Always</dd></div>
            </dl>
          </div>
          <QuickQuote products={calc} taxRate={settings.tax.rate} taxLabel={settings.tax.label} />
        </div>
      </section>

      <section className="wrap py-16" aria-labelledby="hub">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="hub" className="text-3xl font-bold">Pick a product</h2>
            <p className="mt-2 text-ink-soft">One configurable product per range. Any size within its limits.</p>
          </div>
          <Link href="/products" className="text-sm font-medium text-magenta hover:text-magenta-dark">Compare all products</Link>
        </div>
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {divisions.map((d) => {
            const p = products.find((x) => x.division_id === d.id);
            if (!p) return null;
            return <ProductTile key={d.id} href={`/products/${p.slug}`} division={d.slug} name={d.name} tagline={d.tagline} from={fromPrice(p.config, p.pricing)} />;
          })}
        </div>
      </section>

      <section id="how" className="border-y border-plate-line bg-paper" aria-labelledby="how-title">
        <div className="wrap py-16">
          <h2 id="how-title" className="text-3xl font-bold">How an order runs</h2>
          <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Configure', 'Choose size, material and quantity. The price updates as you go, with volume discounts applied automatically.'],
              ['Design or upload', 'Edit a template in the browser, locked to the printable area, or upload finished PDF, SVG, AI or PNG artwork.'],
              ['Approve the proof', 'We render a proof from the exact file we will print. Approve it, or ask for changes and get v2.'],
              ['Print and reorder', 'Approved jobs go straight to production. Your artwork is saved, so next time is one click.'],
            ].map(([t, d], i) => (
              <li key={t} className="border-t-2 border-ink pt-4">
                <span className="font-head text-sm font-bold text-magenta">Step {i + 1}</span>
                <h3 className="mt-1 text-xl font-bold">{t}</h3>
                <p className="mt-2 text-sm text-ink-soft">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="wrap py-16" aria-labelledby="races">
        <div className="grid gap-8 rounded-tile bg-ink p-8 text-white sm:p-12 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div>
            <h2 id="races" className="text-3xl font-bold text-white">Running an event? Send us the entry list.</h2>
            <p className="mt-4 max-w-xl text-plate-dark">
              Design one bib or number board, attach a CSV with numbers and names, and we produce one print file per entrant.
              Long names shrink to fit automatically, so every bib looks right without anyone retyping a thing.
            </p>
            <Link href="/products/race-bibs" className="btn-primary mt-6">Price race bibs</Link>
          </div>
          <pre className="overflow-x-auto rounded-ctl bg-white/5 p-4 text-sm leading-6 text-plate" aria-label="Example entry list">
{`number,name
1,ASHA KUMAR
27,ARJUN RAO
1042,PRIYA SHARMA
2210,VENKATARAMAN SUBRAMANIAM`}
          </pre>
        </div>
      </section>

      {gallery.length > 0 && (
        <section className="wrap pb-8" aria-labelledby="work">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 id="work" className="text-3xl font-bold">Recent work</h2>
            <Link href="/gallery" className="text-sm font-medium text-magenta hover:text-magenta-dark">See the full gallery</Link>
          </div>
          <GalleryGrid items={gallery} />
        </section>
      )}
    </>
  );
}
