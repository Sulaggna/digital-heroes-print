'use client';
import { useState } from 'react';
import { PriceCalculator, type CalcProduct } from './PriceCalculator';
import type { VolumeTier } from '@/lib/types';

export function QuickQuote({ products, taxRate, taxLabel }: { products: { product: CalcProduct; tiers: VolumeTier[] }[]; taxRate: number; taxLabel: string }) {
  const [slug, setSlug] = useState(products[1]?.product.slug ?? products[0]?.product.slug);
  const current = products.find((p) => p.product.slug === slug) ?? products[0];
  if (!current) return null;
  return (
    <div className="rounded-tile border border-plate-line bg-paper p-5 shadow-lift sm:p-6">
      <label className="label" htmlFor="qq-product">Get a price now</label>
      <select id="qq-product" className="field mb-5" value={slug} onChange={(e) => setSlug(e.target.value)}>
        {products.map((p) => <option key={p.product.slug} value={p.product.slug}>{p.product.name}</option>)}
      </select>
      <PriceCalculator key={current.product.slug} product={current.product} tiers={current.tiers} taxRate={taxRate} taxLabel={taxLabel} compact />
    </div>
  );
}
