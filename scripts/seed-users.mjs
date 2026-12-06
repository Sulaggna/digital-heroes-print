// Creates the two test accounts for reviewers (customer + admin) in a NEW
// Supabase project. Reads credentials from the environment; never hard-code them.
//
//   node --env-file=.env.local scripts/seed-users.mjs
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const accounts = [
  { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD, name: 'Press room admin', role: 'admin' },
  { email: process.env.SEED_CUSTOMER_EMAIL, password: process.env.SEED_CUSTOMER_PASSWORD, name: 'Test customer', role: 'customer' },
];
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
const admin = createClient(url, key, { auth: { persistSession: false } });

for (const a of accounts) {
  if (!a.email || !a.password) { console.log(`Skipping ${a.role}: set SEED_${a.role.toUpperCase()}_EMAIL and _PASSWORD`); continue; }
  let id;
  const { data, error } = await admin.auth.admin.createUser({ email: a.email, password: a.password, email_confirm: true, user_metadata: { full_name: a.name } });
  if (error) {
    if (!/already/i.test(error.message)) throw error;
    const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
    id = list.users.find((u) => u.email === a.email)?.id;
    console.log(`${a.email} already exists`);
  } else {
    id = data.user.id;
    console.log(`Created ${a.email}`);
  }
  if (id) {
    const { error: e } = await admin.from('profiles').update({ role: a.role, full_name: a.name }).eq('id', id);
    if (e) throw e;
    console.log(`  role = ${a.role}`);
  }
}
