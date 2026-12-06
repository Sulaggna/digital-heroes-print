import Link from 'next/link';
import { ProductGlyph } from './ProductGlyph';
import { money } from '@/lib/money';

export function ProductTile({ href, division, name, tagline, from }: { href: string; division: string; name: string; tagline: string; from: number }) {
  return (
    <Link href={href} className="crop group block rounded-tile bg-paper p-5 outline-offset-4 transition-colors hover:bg-plate-light">
      <span className="crop-b" aria-hidden="true" />
      <ProductGlyph division={division} className="mb-4 h-24 w-full" />
      <h3 className="text-lg font-bold">{name}</h3>
      <p className="mt-1 min-h-[2.5rem] text-sm text-ink-soft">{tagline}</p>
      <p className="mt-3 text-sm">From <span className="font-medium">{money(from)}</span> each</p>
    </Link>
  );
}
