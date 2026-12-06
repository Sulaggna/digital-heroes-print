import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate } from '@/lib/money';
import { thumbSvg } from '@/lib/thumb';
import { Thumb } from '@/components/Thumb';
import { ActionButton } from '@/components/ActionButton';
import type { Design, Product } from '@/lib/types';

export const metadata = { title: 'Saved designs' };

export default async function Designs() {
  const user = await requireRole('any', '/dashboard/designs');
  const supabase = await supabaseServer();
  const { data } = await supabase.from('designs').select('*, products(slug,name,config)').eq('customer_id', user.id).eq('is_saved', true).order('updated_at', { ascending: false });
  const designs = await Promise.all(((data ?? []) as (Design & { products: Pick<Product, 'slug' | 'name' | 'config'> })[]).map(async (d) => ({ d, svg: await thumbSvg(d.document) })));
  return (
    <div>
      <h1 className="text-3xl font-bold">Saved designs</h1>
      <p className="mt-2 text-ink-soft">Each design keeps its full configuration, so you can order it again or change one detail.</p>
      {designs.length ? (
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {designs.map(({ d, svg }) => {
            const mat = d.products.config.materials.find((m) => m.key === d.config.material)?.label ?? d.config.material;
            const fin = d.products.config.finishes.find((m) => m.key === d.config.finish)?.label ?? d.config.finish;
            return (
              <li key={d.id} className="panel flex flex-col p-4">
                <Thumb svg={svg} label={d.name} className="h-36 w-full" />
                <p className="mt-3 font-medium">{d.name}</p>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-xs text-ink-soft">
                  <dt>Product</dt><dd>{d.products.name}</dd>
                  <dt>Size</dt><dd>{d.config.width_mm} × {d.config.height_mm} mm, {d.config.orientation}</dd>
                  <dt>Stock</dt><dd>{mat}, {fin}</dd>
                  <dt>Quantity</dt><dd>{d.config.quantity.toLocaleString('en-IN')}{d.csv_rows ? ' (entry list)' : ''}</dd>
                  <dt>Artwork</dt><dd>{d.source === 'upload' ? 'Uploaded file' : 'Designed online'}</dd>
                  <dt>Updated</dt><dd>{formatDate(d.updated_at)}</dd>
                </dl>
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <ActionButton url="/api/cart" body={{ design_id: d.id }} redirectTo="/cart" className="btn-primary py-1.5" busyText="Adding…">Add to cart</ActionButton>
                  <Link href={`/design/${d.products.slug}?design=${d.id}`} className="btn-ghost py-1.5">Edit</Link>
                  <ActionButton url={`/api/designs?id=${d.id}`} method="DELETE" className="btn-quiet py-1.5" confirmText="Remove this design from your saved designs?">Remove</ActionButton>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="mt-6 text-ink-soft">No saved designs yet. <Link href="/products" className="text-magenta">Start one</Link>.</p>}
    </div>
  );
}
