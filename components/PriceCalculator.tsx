'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { quote } from '@/lib/pricing';
import { money } from '@/lib/money';
import type { ItemConfig, PricingRule, ProductConfigSchema, VolumeTier } from '@/lib/types';
import { defaultItem, itemQuery, orient } from '@/lib/item';

export interface CalcProduct {
  slug: string;
  name: string;
  config: ProductConfigSchema;
  pricing: PricingRule;
  supports_csv: boolean;
}

export function PriceCalculator({
  product,
  tiers,
  taxRate,
  taxLabel,
  compact = false,
  initial,
}: {
  product: CalcProduct;
  tiers: VolumeTier[];
  taxRate: number;
  taxLabel: string;
  compact?: boolean;
  initial?: Partial<ItemConfig>;
}) {
  const { config } = product;
  const [item, setItem] = useState<ItemConfig>({ ...defaultItem(config), ...initial });
  const [custom, setCustom] = useState(() => !config.sizes.presets.some((p) => sameSize(p.w, p.h, item.width_mm, item.height_mm)));
  const result = useMemo(() => quote({ config, pricing: product.pricing, tiers, item, taxRate }), [config, product.pricing, tiers, item, taxRate]);
  const set = (patch: Partial<ItemConfig>) => setItem((i) => ({ ...i, ...patch }));

  const quickQty = [config.quantity.min, 50, 100, 250, 500, 1000].filter((q, i, a) => q >= config.quantity.min && q <= config.quantity.max && a.indexOf(q) === i).slice(0, 5);
  const id = `calc-${product.slug}`;

  return (
    <div className={compact ? 'space-y-4' : 'grid gap-8 lg:grid-cols-[1fr_320px]'}>
      <div className="space-y-5">
        <fieldset>
          <legend className="label">Size</legend>
          <div className="flex flex-wrap gap-2">
            {config.sizes.presets.map((p) => {
              const [w, h] = config.orientations.length > 1 ? orient(p.w, p.h, item.orientation) : [p.w, p.h];
              const active = !custom && sameSize(p.w, p.h, item.width_mm, item.height_mm);
              return (
                <button key={p.label} type="button" onClick={() => { setCustom(false); set({ width_mm: w, height_mm: h }); }}
                  className={`rounded-ctl border px-3 py-2 text-sm ${active ? 'border-ink bg-ink text-white' : 'border-plate-dark bg-paper hover:border-ink'}`} aria-pressed={active}>
                  {p.label}
                </button>
              );
            })}
            <button type="button" onClick={() => setCustom(true)} aria-pressed={custom}
              className={`rounded-ctl border px-3 py-2 text-sm ${custom ? 'border-ink bg-ink text-white' : 'border-plate-dark bg-paper hover:border-ink'}`}>
              Custom size
            </button>
          </div>
          {custom && (
            <div className="mt-3 flex items-end gap-2">
              <label className="w-28">
                <span className="label">Width (mm)</span>
                <input className="field" type="number" inputMode="decimal" min={1} value={item.width_mm || ''} onChange={(e) => set({ width_mm: Number(e.target.value) })} />
              </label>
              <span className="pb-2 text-ink-faint">×</span>
              <label className="w-28">
                <span className="label">Height (mm)</span>
                <input className="field" type="number" inputMode="decimal" min={1} value={item.height_mm || ''} onChange={(e) => set({ height_mm: Number(e.target.value) })} />
              </label>
            </div>
          )}
          <p className="mt-2 text-xs text-ink-faint">Any size from {config.sizes.min_w} × {config.sizes.min_h} to {config.sizes.max_w} × {config.sizes.max_h} mm.</p>
          {!result.ok && result.errors.size && <p className="mt-1 text-sm text-bad" role="alert">{result.errors.size}</p>}
        </fieldset>

        {config.orientations.length > 1 && (
          <fieldset>
            <legend className="label">Orientation</legend>
            <div className="inline-flex rounded-ctl border border-plate-dark bg-paper p-0.5">
              {config.orientations.map((o) => (
                <button key={o} type="button" aria-pressed={item.orientation === o}
                  onClick={() => { const [w, h] = orient(item.width_mm, item.height_mm, o); set({ orientation: o, width_mm: w, height_mm: h }); }}
                  className={`rounded-[3px] px-3 py-1.5 text-sm capitalize ${item.orientation === o ? 'bg-ink text-white' : 'text-ink-soft'}`}>{o}</button>
              ))}
            </div>
          </fieldset>
        )}

        <div className={compact ? 'grid grid-cols-2 gap-3' : 'grid gap-4 sm:grid-cols-2'}>
          <label>
            <span className="label">Material</span>
            <select className="field" value={item.material} onChange={(e) => set({ material: e.target.value })}>
              {config.materials.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </label>
          <label>
            <span className="label">Finish</span>
            <select className="field" value={item.finish} onChange={(e) => set({ finish: e.target.value })}>
              {config.finishes.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </label>
        </div>

        <div>
          <label htmlFor={`${id}-qty`} className="label">Quantity</label>
          <div className="flex flex-wrap items-center gap-2">
            <input id={`${id}-qty`} className="field w-32" type="number" inputMode="numeric" min={config.quantity.min} max={config.quantity.max}
              value={item.quantity || ''} onChange={(e) => set({ quantity: Math.floor(Number(e.target.value)) })} />
            {quickQty.map((q) => (
              <button key={q} type="button" onClick={() => set({ quantity: q })}
                className={`rounded-ctl px-2.5 py-1.5 text-sm ${item.quantity === q ? 'bg-magenta-tint text-magenta-dark' : 'text-ink-soft hover:text-ink'}`}>{q.toLocaleString('en-IN')}</button>
            ))}
          </div>
          {product.supports_csv && <p className="mt-2 text-xs text-ink-faint">Personalising each one? Attach an entry list in the designer and the quantity follows your rows.</p>}
          {!result.ok && result.errors.quantity && <p className="mt-1 text-sm text-bad" role="alert">{result.errors.quantity}</p>}
        </div>
      </div>

      <div className={compact ? '' : 'lg:sticky lg:top-24 lg:self-start'}>
        <div className={compact ? 'rounded-tile bg-plate-light p-4' : 'crop panel p-5'} aria-live="polite">
          {!compact && <span className="crop-b" aria-hidden="true" />}
          {result.ok ? (
            <>
              <p className="text-sm text-ink-soft">{item.quantity.toLocaleString('en-IN')} pieces, {item.width_mm} × {item.height_mm} mm</p>
              <p key={result.total} className="mt-1 animate-tick font-head text-4xl font-bold tabular-nums">{money(result.total)}</p>
              <p className="text-sm text-ink-soft">{money(result.unit)} each, {taxLabel} included</p>
              <dl className="mt-4 space-y-1 border-t border-plate-line pt-3 text-sm">
                {result.discountPct > 0 && (
                  <div className="flex justify-between text-ok"><dt>Volume discount {result.discountPct}%</dt><dd>−{money(result.savings)}</dd></div>
                )}
                {result.setupFee > 0 && <div className="flex justify-between"><dt className="text-ink-soft">Setup, once per order</dt><dd>{money(result.setupFee)}</dd></div>}
                <div className="flex justify-between"><dt className="text-ink-soft">{taxLabel} {taxRate}% included</dt><dd>{money(result.taxPortion)}</dd></div>
              </dl>
              {result.nextTier && (
                <button type="button" onClick={() => set({ quantity: result.nextTier!.min_qty })} className="mt-3 w-full rounded-ctl bg-yellow-tint px-3 py-2 text-left text-sm hover:bg-yellow/40">
                  Order {result.nextTier.min_qty.toLocaleString('en-IN')} and pay {money(result.nextTier.unitAtTier)} each ({result.nextTier.discount_pct}% off)
                </button>
              )}
              <div className="mt-4 grid gap-2">
                <Link href={`/design/${product.slug}?${itemQuery(item)}`} className="btn-primary">Design it online</Link>
                <Link href={`/design/${product.slug}?${itemQuery(item)}&mode=upload`} className="btn-ghost">Upload finished artwork</Link>
              </div>
            </>
          ) : (
            <p className="text-sm text-ink-soft">Adjust the options to see a price.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function sameSize(aw: number, ah: number, bw: number, bh: number) {
  return (aw === bw && ah === bh) || (aw === bh && ah === bw);
}
