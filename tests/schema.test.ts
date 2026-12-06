import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

const CUSTOMER = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const ADMIN = '33333333-3333-3333-3333-333333333333';

let db: PGlite;

async function as(uid: string | null, sql: string) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  await db.exec(uid ? 'set role authenticated' : 'set role anon');
  try {
    return await db.query<any>(sql);
  } finally {
    await db.exec('reset role');
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(read('tests/fixtures/supabase-stubs.sql'));
  await db.exec(read('supabase/schema.sql'));
  await db.exec(read('supabase/seed.sql'));
  // Re-running both files must be safe (idempotent deploys).
  await db.exec(read('supabase/schema.sql'));
  await db.exec(read('supabase/seed.sql'));
  await db.exec(`grant select, insert, update, delete on all tables in schema public to authenticated, anon;
                 grant usage on all sequences in schema public to authenticated;`);
  await db.exec(`insert into auth.users (id, email) values
    ('${CUSTOMER}', 'c@test'), ('${OTHER}', 'o@test'), ('${ADMIN}', 'a@test');
    update public.profiles set role = 'admin' where id = '${ADMIN}';`);
  const product = (await db.query<any>(`select id from public.products where slug = 'race-bibs'`)).rows[0].id;
  await db.exec(`
    insert into public.orders (id, customer_id, status, payment_status, total) values
      ('aaaaaaaa-0000-0000-0000-000000000001', '${CUSTOMER}', 'proof', 'paid', 1000),
      ('aaaaaaaa-0000-0000-0000-000000000002', '${OTHER}', 'order', 'paid', 2000);
    insert into public.order_items (id, order_id, line_no, product_id, product_slug, product_name, division_slug, config, quantity, unit_price, line_total)
      values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 1, '${product}', 'race-bibs', 'Race bibs', 'race-numbers', '{}', 10, 100, 1000);
    insert into public.production_files (order_id, kind, path) values ('aaaaaaaa-0000-0000-0000-000000000001', 'print_pdf', 'x.pdf');
  `);
});

describe('schema & seed', () => {
  it('creates six divisions each with an active product and a default template', async () => {
    const r = await db.query<any>(`select d.slug, count(p.*) as n,
      bool_or(t.is_default) as has_default from public.divisions d
      join public.products p on p.division_id = d.id
      join public.templates t on t.product_id = p.id group by d.slug`);
    expect(r.rows).toHaveLength(6);
    for (const row of r.rows) expect(row.has_default).toBe(true);
  });

  it('creates a customer profile automatically on signup', async () => {
    const r = await db.query<any>(`select role from public.profiles where id = '${CUSTOMER}'`);
    expect(r.rows[0].role).toBe('customer');
  });

  it('numbers orders from DH10001', async () => {
    const r = await db.query<any>(`select order_number from public.orders order by order_number`);
    expect(r.rows[0].order_number).toMatch(/^DH1000\d$/);
  });
});

describe('row-level security', () => {
  it('lets visitors read the catalogue but no orders', async () => {
    expect((await as(null, 'select * from public.products')).rows.length).toBe(6);
    expect((await as(null, 'select * from public.orders')).rows.length).toBe(0);
  });

  it('shows a customer only their own orders', async () => {
    const r = await as(CUSTOMER, 'select customer_id from public.orders');
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].customer_id).toBe(CUSTOMER);
    expect((await as(OTHER, 'select * from public.order_items')).rows).toHaveLength(0);
  });

  it('never shows production files to customers', async () => {
    expect((await as(CUSTOMER, 'select * from public.production_files')).rows).toHaveLength(0);
    expect((await as(ADMIN, 'select * from public.production_files')).rows).toHaveLength(1);
  });

  it('stops customers changing order status or prices', async () => {
    await as(CUSTOMER, `update public.orders set status = 'completed', total = 1 where customer_id = '${CUSTOMER}'`);
    const r = await db.query<any>(`select status, total from public.orders where customer_id = '${CUSTOMER}'`);
    expect(r.rows[0].status).toBe('proof');
    expect(Number(r.rows[0].total)).toBe(1000);
  });

  it('stops customers promoting themselves to admin', async () => {
    await expect(as(CUSTOMER, `update public.profiles set role = 'admin' where id = '${CUSTOMER}'`)).rejects.toThrow(/administrator/);
    // but they can edit their own name
    await as(CUSTOMER, `update public.profiles set full_name = 'Test Customer' where id = '${CUSTOMER}'`);
    const r = await db.query<any>(`select full_name, role from public.profiles where id = '${CUSTOMER}'`);
    expect(r.rows[0]).toEqual({ full_name: 'Test Customer', role: 'customer' });
  });

  it('lets admins see every order', async () => {
    expect((await as(ADMIN, 'select * from public.orders')).rows).toHaveLength(2);
  });

  it('scopes artwork storage to the uploader folder', async () => {
    await as(CUSTOMER, `insert into storage.objects (bucket_id, name) values ('artwork', '${CUSTOMER}/logo.png')`);
    await expect(as(CUSTOMER, `insert into storage.objects (bucket_id, name) values ('artwork', '${OTHER}/x.png')`)).rejects.toThrow();
    await expect(as(CUSTOMER, `insert into storage.objects (bucket_id, name) values ('production', 'DH10001/x.pdf')`)).rejects.toThrow();
  });
});
