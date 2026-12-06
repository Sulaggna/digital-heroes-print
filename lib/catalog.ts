import 'server-only';
import { supabaseServer } from './supabase/server';
import { effectiveTiers } from './pricing';
import type { Division, Product, Template, VolumeTier } from './types';

export interface Settings {
  tax: { label: string; rate: number; inclusive: boolean };
  currency: { code: string; symbol: string; locale: string };
  business: { name: string; address: string; tax_id: string; email: string };
}

const DEFAULT_SETTINGS: Settings = {
  tax: { label: 'GST', rate: 18, inclusive: true },
  currency: { code: 'INR', symbol: '₹', locale: 'en-IN' },
  business: { name: 'Digital Heroes Print', address: '', tax_id: '', email: '' },
};

export async function getSettings(): Promise<Settings> {
  const supabase = await supabaseServer();
  const { data } = await supabase.from('settings').select('key,value');
  const s: Settings = structuredClone(DEFAULT_SETTINGS);
  for (const row of data ?? []) (s as unknown as Record<string, unknown>)[row.key] = row.value;
  return s;
}

export async function getDivisions(): Promise<Division[]> {
  const supabase = await supabaseServer();
  const { data } = await supabase.from('divisions').select('*').eq('active', true).order('sort');
  return (data ?? []) as Division[];
}

export async function getProducts(): Promise<Product[]> {
  const supabase = await supabaseServer();
  const { data } = await supabase.from('products').select('*, divisions(slug,name)').eq('active', true).order('sort');
  return (data ?? []) as Product[];
}

export interface ProductBundle {
  product: Product;
  templates: Template[];
  tiers: VolumeTier[];
}

export async function getProductBundle(slug: string): Promise<ProductBundle | null> {
  const supabase = await supabaseServer();
  const { data: product } = await supabase.from('products').select('*, divisions(slug,name)').eq('slug', slug).maybeSingle();
  if (!product) return null;
  const [{ data: templates }, { data: tiers }] = await Promise.all([
    supabase.from('templates').select('*').eq('product_id', product.id).eq('active', true).order('sort'),
    supabase.from('volume_tiers').select('product_id,min_qty,discount_pct'),
  ]);
  return {
    product: product as Product,
    templates: (templates ?? []) as Template[],
    tiers: effectiveTiers((tiers ?? []) as (VolumeTier & { product_id: string | null })[], product.id),
  };
}
