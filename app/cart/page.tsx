import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getSettings } from '@/lib/catalog';
import { effectiveTiers, orderTotals, quote } from '@/lib/pricing';
import { money } from '@/lib/money';
import { thumbSvg } from '@/lib/thumb';
import { Thumb } from '@/components/Thumb';
import { ActionButton } from '@/components/ActionButton';
import { CheckoutButton } from '@/components/CheckoutButton';
import type { Design, Product, VolumeTier } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Cart' };

export default async function CartPage() {
  const user = await requireRole('any', '/cart');
  const supabase = await supabaseServer();
  const settings = await getSettings();
  const { data: cart } = await supabase.from('cart_items').select('design_id, designs(*, products(*))').eq('customer_id', user.id).order('created_at');
  const { data: tiers } = await supabase.from('volume_tiers').select('product_id,min_qty,discount_pct');

  const lines = await Promise.all((cart ?? []).map(async (c) => {
    const d = c.designs as unknown as Design & { products: Product };
    const p = d.products;
    const q = quote({ config: p.config, pricing: p.pricing, tiers: effectiveTiers((tiers ?? []) as (VolumeTier & { product_id: string | null })[], p.id), item: d.config, taxRate: settings.tax.rate });
    return { d, p, q, svg: await thumbSvg(d.document) };
  }));
  const totals = orderTotals(lines.map((l) => (l.q.ok ? l.q.total : 0)), settings.tax.rate);
  const blocked = lines.some((l) => !l.q.ok || !l.p.active);

  return (
    <div className="wrap py-10">
      <h1 className="text-3xl font-bold">Your cart</h1>
      {!lines.length ? (
        <div className="panel mt-8 p-8">
          <p className="text-ink-soft">Your cart is empty. Pick a product, set the size and quantity, then design or upload your artwork.</p>
          <Link href="/products" className="btn-primary mt-4">Browse products</Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
          <ul className="space-y-4">
            {lines.map(({ d, p, q, svg }) => (
              <li key={d.id} className="panel flex flex-col gap-4 p-4 sm:flex-row">
                <Thumb svg={svg} label={`Preview of ${d.name}`} />
                <div className="flex-1">
                  <p className="font-medium">{d.name}</p>
                  <p className="text-sm text-ink-soft">{p.name}, {d.config.width_mm} × {d.config.height_mm} mm, {p.config.materials.find((m) => m.key === d.config.material)?.label}, {p.config.finishes.find((m) => m.key === d.config.finish)?.label}</p>
                  <p className="text-sm text-ink-soft">{d.config.quantity.toLocaleString('en-IN')} pieces{d.csv_rows ? `, one per entry-list row` : ''}{d.source === 'upload' ? ', uploaded artwork' : ''}</p>
                  {!q.ok && <p className="mt-1 text-sm text-bad">{Object.values(q.errors)[0]} Edit the design to fix it.</p>}
                  <div className="mt-3 flex flex-wrap gap-3 text-sm">
                    <Link href={`/design/${p.slug}?design=${d.id}`} className="font-medium text-magenta">Edit</Link>
                    <ActionButton url={`/api/cart?design_id=${d.id}`} method="DELETE" className="text-ink-soft hover:text-bad" busyText="Removing…">Remove</ActionButton>
                  </div>
                </div>
                <div className="text-right">
                  {q.ok && <>
                    <p className="font-head text-xl font-bold">{money(q.total)}</p>
                    <p className="text-sm text-ink-soft">{money(q.unit)} each</p>
                    {q.discountPct > 0 && <p className="text-sm text-ok">{q.discountPct}% volume discount</p>}
                  </>}
                </div>
              </li>
            ))}
          </ul>
          <div className="crop panel h-fit p-5 lg:sticky lg:top-24">
            <span className="crop-b" aria-hidden="true" />
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-ink-soft">Excluding {settings.tax.label}</dt><dd>{money(totals.exTax)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-soft">{settings.tax.label} {settings.tax.rate}%</dt><dd>{money(totals.tax)}</dd></div>
              <div className="flex justify-between border-t border-plate-line pt-2 text-base"><dt className="font-medium">Total</dt><dd className="font-head text-2xl font-bold">{money(totals.total)}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-ink-faint">Prices are checked again when you pay. You will approve a proof before anything is printed.</p>
            <CheckoutButton disabled={blocked} />
          </div>
        </div>
      )}
    </div>
  );
}
