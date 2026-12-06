import Link from 'next/link';
import { DOCS } from '@/lib/docs-content.generated';

export const metadata = { title: 'Documentation' };

export default function DocsIndex() {
  return (
    <div>
      <h1 className="text-4xl font-bold">Digital Heroes Print: documentation</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">
        A custom web-to-print platform built for the Digital Heroes PRD (Level 2). Start with the overview, then read the
        decisions: they record every gap in the brief and how it was resolved.
      </p>
      <ul className="mt-8 grid gap-6 sm:grid-cols-2">
        {DOCS.map((d) => (
          <li key={d.slug}>
            <Link href={`/docs/${d.slug}`} className="crop block rounded-tile bg-paper p-5 hover:bg-plate-light">
              <span className="crop-b" aria-hidden="true" />
              <span className="font-head text-lg font-bold">{d.title}</span>
              <span className="mt-1 block text-sm text-ink-soft">{d.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="panel mt-10 grid gap-3 p-5 text-sm sm:grid-cols-2">
        <p><span className="text-ink-soft">Live site</span><br /><Link href="/" className="font-medium text-magenta">digital-heroes-print-red.vercel.app</Link></p>
        <p><span className="text-ink-soft">Source code</span><br /><a href="https://github.com/Sulaggna/digital-heroes-print" className="font-medium text-magenta">github.com/Sulaggna/digital-heroes-print</a></p>
      </div>
    </div>
  );
}
