import Link from 'next/link';
import { getDivisions } from '@/lib/catalog';
import { getGallery } from '@/lib/gallery';
import { GalleryGrid } from '@/components/GalleryGrid';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Our work' };

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range } = await searchParams;
  const [divisions, items] = await Promise.all([getDivisions(), getGallery(range)]);
  return (
    <div className="wrap py-12">
      <h1 className="text-4xl font-bold">Our work</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">Jobs from each range, rendered by the same engine that makes our print files.</p>
      <nav className="mt-8 flex flex-wrap gap-2" aria-label="Filter by range">
        <Link href="/gallery" className={`rounded-ctl border px-3 py-1.5 text-sm ${!range ? 'border-ink bg-ink text-white' : 'border-plate-dark bg-paper'}`}>All</Link>
        {divisions.map((d) => (
          <Link key={d.slug} href={`/gallery?range=${d.slug}`} className={`rounded-ctl border px-3 py-1.5 text-sm ${range === d.slug ? 'border-ink bg-ink text-white' : 'border-plate-dark bg-paper'}`}>{d.name}</Link>
        ))}
      </nav>
      <div className="mt-10"><GalleryGrid items={items} /></div>
    </div>
  );
}
