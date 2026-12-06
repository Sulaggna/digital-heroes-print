import type { GalleryCard } from '@/lib/gallery';

export function GalleryGrid({ items }: { items: GalleryCard[] }) {
  if (!items.length) return <p className="text-ink-soft">No work published in this range yet.</p>;
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((g) => (
        <li key={g.id} className="group">
          <figure>
            <div className="flex aspect-square items-center justify-center rounded-tile bg-plate p-6">
              {g.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={g.imageUrl} alt={g.title} className="max-h-full max-w-full object-contain" />
              ) : g.svg ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`data:image/svg+xml;utf8,${encodeURIComponent(g.svg)}`} alt={`${g.title}: ${g.description}`}
                  className="h-full w-full object-contain [filter:drop-shadow(0_10px_12px_rgba(35,39,46,.22))]" />
              ) : null}
            </div>
            <figcaption className="mt-3">
              <p className="font-medium">{g.title}</p>
              <p className="text-sm text-ink-soft">{g.division.name}. {g.description}</p>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
