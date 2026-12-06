import 'server-only';
import { supabaseServer } from './supabase/server';
import { documentFromTemplate } from './design';
import { renderSvg } from './print/svg';
import type { PrintSpec, Template } from './types';

export interface GalleryCard {
  id: string;
  title: string;
  description: string;
  division: { slug: string; name: string };
  svg: string | null; // rendered sample (same engine as production)
  imageUrl: string | null; // uploaded photo
  aspect: number;
}

interface Sample { product: string; template: string; config: { width_mm: number; height_mm: number }; values: Record<string, string>; background?: string }

export async function getGallery(divisionSlug?: string, limit?: number): Promise<GalleryCard[]> {
  const supabase = await supabaseServer();
  let q = supabase.from('gallery_items').select('id,title,description,image_path,sample,sort,divisions!inner(slug,name)').eq('published', true).order('sort');
  if (divisionSlug) q = q.eq('divisions.slug', divisionSlug);
  if (limit) q = q.limit(limit);
  const { data: items } = await q;
  if (!items?.length) return [];

  const slugs = [...new Set(items.map((i) => (i.sample as Sample | null)?.product).filter(Boolean))] as string[];
  const { data: products } = await supabase.from('products').select('id,slug,print_spec,templates(*)').in('slug', slugs);

  return items.map((i) => {
    const division = i.divisions as unknown as { slug: string; name: string };
    const sample = i.sample as Sample | null;
    let svg: string | null = null;
    let aspect = 4 / 3;
    if (sample) {
      const p = products?.find((x) => x.slug === sample.product);
      const t = (p?.templates as Template[] | undefined)?.find((x) => x.slug === sample.template);
      if (p && t) {
        const doc = documentFromTemplate({ ...t, background: sample.background ?? t.background }, sample.config, p.print_spec as PrintSpec, sample.values);
        // Show the trimmed piece: no bleed in the gallery.
        svg = renderSvg({ ...doc, bleed_mm: 0 }).svg;
        aspect = sample.config.width_mm / sample.config.height_mm;
      }
    }
    const imageUrl = i.image_path ? supabase.storage.from('gallery').getPublicUrl(i.image_path).data.publicUrl : null;
    return { id: i.id, title: i.title, description: i.description, division, svg, imageUrl, aspect };
  });
}
