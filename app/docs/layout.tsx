import Link from 'next/link';
import { DOCS } from '@/lib/docs-content.generated';

export const metadata = { title: { default: 'Documentation', template: '%s · Documentation · Digital Heroes Print' } };

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="wrap grid gap-10 py-10 lg:grid-cols-[220px_1fr]">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <p className="font-head text-lg font-bold">Documentation</p>
        <p className="mt-1 text-sm text-ink-soft">PRD Level 2 submission</p>
        <nav className="mt-5 flex gap-1 overflow-x-auto lg:flex-col" aria-label="Documentation">
          {DOCS.map((d) => (
            <Link key={d.slug} href={`/docs/${d.slug}`} className="whitespace-nowrap rounded-ctl px-3 py-2 text-sm hover:bg-plate">{d.title}</Link>
          ))}
        </nav>
        <div className="mt-6 hidden space-y-2 border-t border-plate-line pt-4 text-sm lg:block">
          <a href="https://github.com/Sulaggna/digital-heroes-print" className="block text-magenta hover:text-magenta-dark">Source code on GitHub</a>
          <Link href="/" className="block text-ink-soft hover:text-ink">Open the live site</Link>
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
