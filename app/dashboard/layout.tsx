import Link from 'next/link';
import { requireRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole('any', '/dashboard');
  const nav = [
    { href: '/dashboard', label: 'Overview' },
    { href: '/dashboard/orders', label: 'Orders' },
    { href: '/dashboard/designs', label: 'Saved designs' },
    { href: '/dashboard/profile', label: 'Profile' },
  ];
  return (
    <div className="wrap grid gap-8 py-8 md:grid-cols-[200px_1fr]">
      <aside>
        <p className="font-head font-bold">{user.full_name || user.email}</p>
        <p className="text-sm text-ink-soft">{user.role === 'admin' ? 'Administrator' : 'Customer account'}</p>
        <nav className="mt-4 flex gap-1 overflow-x-auto md:flex-col" aria-label="Account">
          {nav.map((n) => <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-ctl px-3 py-2 text-sm hover:bg-plate">{n.label}</Link>)}
          {user.role === 'admin' && <Link href="/admin" className="whitespace-nowrap rounded-ctl px-3 py-2 text-sm text-magenta hover:bg-plate">Production console</Link>}
        </nav>
        <form action="/auth/signout" method="post" className="mt-4"><button className="btn-quiet px-3">Sign out</button></form>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
