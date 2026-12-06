import Link from 'next/link';
import { requireRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole('admin', '/admin');
  const nav = [
    { href: '/admin', label: 'Pipeline' },
    { href: '/admin/jobs', label: 'Job database' },
    { href: '/admin/reports', label: 'Reports' },
    { href: '/admin/products', label: 'Products & templates' },
    { href: '/admin/users', label: 'Users' },
  ];
  return (
    <div>
      <div className="border-b border-plate-line bg-ink text-white">
        <nav className="mx-auto flex w-full max-w-[1600px] gap-1 px-4 sm:px-6 overflow-x-auto py-2 text-sm" aria-label="Production console">
          <span className="mr-3 whitespace-nowrap py-1.5 font-head font-bold">Production console</span>
          {nav.map((n) => <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-ctl px-3 py-1.5 text-plate hover:bg-white/10 hover:text-white">{n.label}</Link>)}
        </nav>
      </div>
      <div className="mx-auto w-full max-w-[1600px] px-4 py-8 sm:px-6">{children}</div>
    </div>
  );
}
