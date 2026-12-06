import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap py-24">
      <h1 className="text-3xl font-bold">This page is off the press</h1>
      <p className="mt-3 text-ink-soft">The link may be old, or the item belongs to another account.</p>
      <Link href="/" className="btn-primary mt-6">Back to the shop</Link>
    </div>
  );
}
