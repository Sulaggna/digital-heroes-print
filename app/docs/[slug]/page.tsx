import { notFound } from 'next/navigation';
import { DOCS } from '@/lib/docs-content.generated';

export function generateStaticParams() {
  return DOCS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = DOCS.find((x) => x.slug === slug);
  return { title: d?.title ?? 'Documentation' };
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = DOCS.find((d) => d.slug === slug);
  if (!doc) notFound();
  // Content is our own repository markdown, rendered at build time.
  return <article className="doc-prose" dangerouslySetInnerHTML={{ __html: doc.html }} />;
}
