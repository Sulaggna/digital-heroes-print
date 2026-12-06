import Link from 'next/link';
import { Wordmark } from './Wordmark';

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-ink text-plate">
      <div className="h-1.5 w-full" style={{ background: 'linear-gradient(90deg,#009FE3 0 25%,#E6007E 25% 50%,#FFED00 50% 75%,#23272E 75%)' }} aria-hidden="true" />
      <div className="wrap grid gap-10 py-12 sm:grid-cols-3">
        <div>
          <Wordmark light />
          <p className="mt-4 max-w-xs text-sm text-plate-dark">Six print divisions under one roof in Bengaluru. Every job is proofed before it reaches the press.</p>
        </div>
        <nav className="text-sm" aria-label="Footer">
          <p className="mb-3 font-medium text-white">Shop</p>
          <ul className="space-y-2 text-plate-dark">
            <li><Link href="/products" className="hover:text-white">All products</Link></li>
            <li><Link href="/gallery" className="hover:text-white">Our work</Link></li>
            <li><Link href="/dashboard" className="hover:text-white">Your orders</Link></li>
            <li><Link href="/docs" className="hover:text-white">Documentation</Link></li>
          </ul>
        </nav>
        <div className="text-sm text-plate-dark">
          <p className="mb-3 font-medium text-white">Talk to the press room</p>
          <p>orders@digitalheroes.co.in</p>
          <p className="mt-1">Mon–Sat, 9:00–18:00 IST</p>
        </div>
      </div>
    </footer>
  );
}
