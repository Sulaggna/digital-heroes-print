import { supabaseServer } from '@/lib/supabase/server';
import { getSession } from '@/lib/auth';
import { formatDate, money } from '@/lib/money';
import { PatchButton } from '@/components/admin/PatchButton';

export const metadata = { title: 'Users' };

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const me = await getSession();
  const supabase = await supabaseServer();
  let query = supabase.from('profiles').select('*, orders(total,payment_status)').order('created_at', { ascending: false }).limit(300);
  if (q) query = query.or(`email.ilike.%${q.replace(/[%,()]/g, '')}%,full_name.ilike.%${q.replace(/[%,()]/g, '')}%,company.ilike.%${q.replace(/[%,()]/g, '')}%`);
  const { data } = await query;
  const users = (data ?? []) as { id: string; email: string; full_name: string | null; company: string | null; role: 'customer' | 'admin'; disabled: boolean; created_at: string; orders: { total: number; payment_status: string }[] }[];
  return (
    <div>
      <h1 className="text-3xl font-bold">Users</h1>
      <form className="mt-6 flex max-w-md gap-2" role="search"><input name="q" defaultValue={q} className="field" placeholder="Name, email or company" /><button className="btn-primary">Search</button></form>
      <div className="mt-6 overflow-x-auto">
        <table className="table panel">
          <thead><tr><th>User</th><th>Joined</th><th>Paid orders</th><th>Spend</th><th>Role</th><th>Access</th></tr></thead>
          <tbody>
            {users.map((u) => {
              const paid = u.orders.filter((o) => o.payment_status === 'paid');
              const self = u.id === me?.id;
              return (
                <tr key={u.id} className={u.disabled ? 'opacity-60' : ''}>
                  <td><span className="font-medium">{u.full_name || '—'}</span>{u.company && <span className="text-ink-soft">, {u.company}</span>}<span className="block text-xs text-ink-faint">{u.email}</span></td>
                  <td>{formatDate(u.created_at)}</td>
                  <td>{paid.length}</td>
                  <td>{money(paid.reduce((a, o) => a + o.total, 0))}</td>
                  <td>
                    <span className="mr-2 capitalize">{u.role}</span>
                    {!self && <RoleButton id={u.id} role={u.role} />}
                  </td>
                  <td>{self ? <span className="text-xs text-ink-faint">You</span> : <DisableButton id={u.id} disabled={u.disabled} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RoleButton({ id, role }: { id: string; role: 'customer' | 'admin' }) {
  return <PatchButton id={id} body={{ role: role === 'admin' ? 'customer' : 'admin' }} label={role === 'admin' ? 'Make customer' : 'Make admin'} confirm={role === 'admin' ? 'Remove admin access for this user?' : 'Give this user full admin access?'} />;
}
function DisableButton({ id, disabled }: { id: string; disabled: boolean }) {
  return <PatchButton id={id} body={{ disabled: !disabled }} label={disabled ? 'Enable' : 'Disable'} confirm={disabled ? undefined : 'Disable this account? They will not be able to sign in.'} />;
}

