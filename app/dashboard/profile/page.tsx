import { requireRole } from '@/lib/auth';
import { ProfileForm } from '@/components/ProfileForm';

export const metadata = { title: 'Profile' };

export default async function Profile() {
  const user = await requireRole('any', '/dashboard/profile');
  return (
    <div className="max-w-lg">
      <h1 className="text-3xl font-bold">Profile</h1>
      <p className="mt-2 text-ink-soft">Used on your invoices and for delivery questions.</p>
      <ProfileForm initial={{ id: user.id, email: user.email, full_name: user.full_name ?? '', company: user.company ?? '', phone: user.phone ?? '' }} />
    </div>
  );
}
