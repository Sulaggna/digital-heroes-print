import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { isConfigured } from '@/lib/env';
import { Wordmark } from './Wordmark';

export async function SiteHeader() {
  const session = isConfigured() ? await getSession() : null;
  const links = [
    { href: '/products', label: 'Products' },
    { href: '/gallery', label: 'Our work' },
    { href: '/#how', label: 'How it works' },
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-plate-line bg-paper/95 backdrop-blur">
      <div className="wrap flex h-16 items-center gap-3 sm:gap-6">
        <Link href="/" className="shrink-0" aria-label="Digital Heroes Print home"><Wordmark /></Link>
        <nav className="hidden flex-1 items-center gap-5 text-sm md:flex" aria-label="Main">
          {links.map((l) => <Link key={l.href} href={l.href} className="text-ink-soft hover:text-ink">{l.label}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-1 text-sm sm:gap-2">
          {session ? (
            <>
              {session.role === 'admin' && <Link href="/admin" className="btn-quiet hidden sm:inline-flex">Production</Link>}
              <Link href="/cart" className="btn-quiet hidden sm:inline-flex">Cart</Link>
              <Link href="/dashboard" className="btn-ghost px-3">Account</Link>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-quiet px-2 sm:px-4">Sign in</Link>
              <Link href="/signup" className="btn-primary hidden sm:inline-flex">Create account</Link>
            </>
          )}
          <details className="relative md:hidden">
            <summary className="btn-ghost list-none px-3" aria-label="Menu">Menu</summary>
            <div className="absolute right-0 mt-2 w-48 rounded-tile border border-plate-line bg-paper p-2 shadow-lift">
              {links.map((l) => <Link key={l.href} href={l.href} className="block rounded-ctl px-3 py-2 hover:bg-plate-light">{l.label}</Link>)}
              {session ? <Link href="/cart" className="block rounded-ctl px-3 py-2 hover:bg-plate-light">Cart</Link> : <Link href="/signup" className="block rounded-ctl px-3 py-2 font-medium text-magenta hover:bg-plate-light">Create account</Link>}
              {session?.role === 'admin' && <Link href="/admin" className="block rounded-ctl px-3 py-2 hover:bg-plate-light">Production</Link>}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
