-- =====================================================================
-- Digital Heroes web-to-print platform: database schema
-- Run once in a NEW Supabase project (SQL editor), then run seed.sql.
-- Every table has row-level security; the browser only ever uses the
-- anon key, and privileged work happens in server routes with the
-- service-role key after an explicit role check.
-- =====================================================================

-- gen_random_uuid() is built into Postgres 13+, no extension needed.

-- ---------- enums ----------------------------------------------------
do $$ begin
  create type user_role as enum ('customer', 'admin');
exception when duplicate_object then null; end $$;

-- Pipeline from the PRD (§11): QUOTE → ORDER → ARTWORK → PROOF → PRODUCTION → COMPLETED
do $$ begin
  create type order_status as enum ('quote', 'order', 'artwork', 'proof', 'production', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_status as enum ('unpaid', 'paid', 'refunded');
exception when duplicate_object then null; end $$;

do $$ begin
  create type proof_status as enum ('pending', 'approved', 'changes_requested', 'superseded');
exception when duplicate_object then null; end $$;

-- ---------- helpers --------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- organisations (future corporate / multi-account) --------
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  billing_email text,
  created_at timestamptz not null default now()
);

-- ---------- profiles -------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  company text,
  phone text,
  role user_role not null default 'customer',
  organization_id uuid references public.organizations (id) on delete set null,
  disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_role_idx on public.profiles (role);
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- is_admin() is SECURITY DEFINER so policies can call it without recursing
-- through the profiles policies.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and not disabled
  );
$$;

-- New auth user → profile row (always 'customer'; admins are promoted explicitly).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Customers may edit their own profile but never their role / disabled flag.
create or replace function public.guard_profile_privileges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.disabled is distinct from old.disabled
      or new.organization_id is distinct from old.organization_id)
     and auth.uid() is not null          -- end-user request (SQL editor / service role have no uid)
     and not public.is_admin() then
    raise exception 'Only an administrator can change role, status or organisation';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_privileges();

-- ---------- settings -------------------------------------------------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------- catalogue ------------------------------------------------
create table if not exists public.divisions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tagline text not null default '',
  description text not null default '',
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- One product row models every size/material/quantity variant (PRD §4).
--   config     : { sizes:{min_w,max_w,min_h,max_h,presets[]}, materials[], finishes[],
--                  orientations[], quantity:{min,max,step} }
--   pricing    : { base_unit, rate_per_cm2, setup_fee, min_unit }   (minor units, tax-inclusive)
--   print_spec : { bleed_mm, safe_mm, dpi, corner_radius_mm }
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  division_id uuid not null references public.divisions (id) on delete restrict,
  slug text not null unique,
  name text not null,
  summary text not null default '',
  description text not null default '',
  config jsonb not null,
  pricing jsonb not null,
  print_spec jsonb not null,
  supports_csv boolean not null default false,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_division_idx on public.products (division_id);
drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- Volume discounts. product_id null = applies to every product without its own tiers.
create table if not exists public.volume_tiers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products (id) on delete cascade,
  min_qty int not null check (min_qty > 1),
  discount_pct numeric(5,2) not null check (discount_pct > 0 and discount_pct < 90)
);
create unique index if not exists volume_tiers_unique
  on public.volume_tiers (coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid), min_qty);

-- Templates: starting layouts + placeholders with fitting rules, expressed as
-- fractions of the print area so they work at any configured size.
create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  slug text not null,
  name text not null,
  background text not null default '#FFFFFF',
  elements jsonb not null default '[]'::jsonb,
  is_default boolean not null default false,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (product_id, slug)
);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  division_id uuid not null references public.divisions (id) on delete cascade,
  title text not null,
  description text not null default '',
  image_path text,            -- path in the public "gallery" bucket (admin uploads)
  sample jsonb,               -- or a rendered sample: { product_slug, template_slug, values }
  published boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- designs (saved artwork) ----------------------------------
create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id),
  template_id uuid references public.templates (id) on delete set null,
  name text not null default 'Untitled design',
  config jsonb not null,           -- { width_mm, height_mm, material, finish, orientation, quantity }
  document jsonb,                  -- designer document (null for upload-only artwork)
  source text not null default 'designer' check (source in ('designer', 'upload')),
  upload_path text,                -- artwork bucket path for uploaded artwork
  upload_mime text,
  csv_path text,                   -- artwork bucket path for variable-data CSV
  csv_rows int,
  is_saved boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists designs_customer_idx on public.designs (customer_id, updated_at desc);
drop trigger if exists designs_touch on public.designs;
create trigger designs_touch before update on public.designs
  for each row execute function public.touch_updated_at();

create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  design_id uuid not null references public.designs (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (customer_id, design_id)
);

-- ---------- orders ---------------------------------------------------
create sequence if not exists public.order_number_seq start 10001;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('DH' || nextval('public.order_number_seq')::text),
  customer_id uuid not null references public.profiles (id),
  organization_id uuid references public.organizations (id),
  status order_status not null default 'quote',
  payment_status payment_status not null default 'unpaid',
  currency text not null default 'INR',
  tax_label text not null default 'GST',
  tax_rate numeric(5,2) not null default 18,
  subtotal_ex_tax bigint not null default 0,   -- minor units (paise)
  tax_total bigint not null default 0,
  total bigint not null default 0,             -- tax-inclusive
  stripe_session_id text,
  stripe_payment_intent text,
  payment_ref text,
  gateway text,                                -- 'razorpay' | 'stripe' | 'test'
  gateway_order_id text,
  gateway_payment_id text,
  paid_at timestamptz,
  completed_at timestamptz,
  archived boolean not null default false,
  reorder_of uuid references public.orders (id),
  customer_note text,
  billing jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_customer_idx on public.orders (customer_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);
create index if not exists orders_gateway_order_idx on public.orders (gateway_order_id);
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  line_no int not null,
  product_id uuid not null references public.products (id),
  product_slug text not null,
  product_name text not null,
  division_slug text not null,
  design_id uuid references public.designs (id) on delete set null,
  config jsonb not null,
  document jsonb,                 -- snapshot at order time (designs can change later)
  source text not null default 'designer',
  upload_path text,
  upload_mime text,
  csv_path text,
  csv_rows int,
  quantity int not null check (quantity > 0),
  unit_price bigint not null,
  discount_pct numeric(5,2) not null default 0,
  setup_fee bigint not null default 0,
  line_total bigint not null,
  files_ready boolean not null default false,
  created_at timestamptz not null default now(),
  unique (order_id, line_no)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- Versioned proofs: v1, v2 … per order line (PRD §8)
create table if not exists public.proofs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  version int not null check (version > 0),
  document jsonb,
  upload_path text,
  upload_mime text,
  preview_path text,              -- proofs bucket, rendered by the print engine
  status proof_status not null default 'pending',
  issued_by uuid references public.profiles (id),
  issued_note text,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  unique (order_item_id, version)
);
create index if not exists proofs_order_idx on public.proofs (order_id);

-- Approval log: who did what to which version, and when.
create table if not exists public.proof_events (
  id uuid primary key default gen_random_uuid(),
  proof_id uuid not null references public.proofs (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  actor_role user_role,
  action text not null check (action in ('issued', 'approved', 'changes_requested', 'superseded')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists proof_events_order_idx on public.proof_events (order_id, created_at);

-- Pipeline history
create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  from_status order_status,
  to_status order_status not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on public.order_events (order_id, created_at);

-- Production output (admin only). Paths follow OrderID_ProductType_Date_Output.
create table if not exists public.production_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_item_id uuid references public.order_items (id) on delete cascade,
  proof_id uuid references public.proofs (id) on delete set null,
  kind text not null check (kind in ('print_pdf', 'print_png', 'row_pdf', 'row_png', 'merged_pdf', 'bundle_zip', 'source')),
  path text not null,
  bytes bigint,
  row_index int,
  created_at timestamptz not null default now()
);
create index if not exists production_files_order_idx on public.production_files (order_id);

create table if not exists public.email_log (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  subject text not null,
  template text not null,
  order_id uuid references public.orders (id) on delete set null,
  status text not null default 'logged',
  error text,
  created_at timestamptz not null default now()
);

-- ---------- row-level security --------------------------------------
alter table public.organizations   enable row level security;
alter table public.profiles        enable row level security;
alter table public.settings        enable row level security;
alter table public.divisions       enable row level security;
alter table public.products        enable row level security;
alter table public.volume_tiers    enable row level security;
alter table public.templates       enable row level security;
alter table public.gallery_items   enable row level security;
alter table public.designs         enable row level security;
alter table public.cart_items      enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.proofs          enable row level security;
alter table public.proof_events    enable row level security;
alter table public.order_events    enable row level security;
alter table public.production_files enable row level security;
alter table public.email_log       enable row level security;

-- organisations
drop policy if exists org_admin on public.organizations;
create policy org_admin on public.organizations for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists org_member_read on public.organizations;
create policy org_member_read on public.organizations for select
  using (id in (select organization_id from public.profiles where id = auth.uid()));

-- profiles
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- public catalogue: anyone can read active rows; admins manage everything
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select using (true);
drop policy if exists settings_admin on public.settings;
create policy settings_admin on public.settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists divisions_read on public.divisions;
create policy divisions_read on public.divisions for select using (active or public.is_admin());
drop policy if exists divisions_admin on public.divisions;
create policy divisions_admin on public.divisions for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists products_read on public.products;
create policy products_read on public.products for select using (active or public.is_admin());
drop policy if exists products_admin on public.products;
create policy products_admin on public.products for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists tiers_read on public.volume_tiers;
create policy tiers_read on public.volume_tiers for select using (true);
drop policy if exists tiers_admin on public.volume_tiers;
create policy tiers_admin on public.volume_tiers for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists templates_read on public.templates;
create policy templates_read on public.templates for select using (active or public.is_admin());
drop policy if exists templates_admin on public.templates;
create policy templates_admin on public.templates for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists gallery_read on public.gallery_items;
create policy gallery_read on public.gallery_items for select using (published or public.is_admin());
drop policy if exists gallery_admin on public.gallery_items;
create policy gallery_admin on public.gallery_items for all using (public.is_admin()) with check (public.is_admin());

-- designs & cart: owner only (admins can read designs for support)
drop policy if exists designs_owner on public.designs;
create policy designs_owner on public.designs for all using (customer_id = auth.uid()) with check (customer_id = auth.uid());
drop policy if exists designs_admin_read on public.designs;
create policy designs_admin_read on public.designs for select using (public.is_admin());

drop policy if exists cart_owner on public.cart_items;
create policy cart_owner on public.cart_items for all using (customer_id = auth.uid()) with check (customer_id = auth.uid());

-- orders and their children: customers read their own; every write goes
-- through server routes (service role) so prices and statuses can't be forged.
drop policy if exists orders_owner_read on public.orders;
create policy orders_owner_read on public.orders for select using (customer_id = auth.uid() or public.is_admin());
drop policy if exists orders_admin_write on public.orders;
create policy orders_admin_write on public.orders for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists items_owner_read on public.order_items;
create policy items_owner_read on public.order_items for select using (
  public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
drop policy if exists items_admin_write on public.order_items;
create policy items_admin_write on public.order_items for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists proofs_owner_read on public.proofs;
create policy proofs_owner_read on public.proofs for select using (
  public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
drop policy if exists proofs_admin_write on public.proofs;
create policy proofs_admin_write on public.proofs for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists proof_events_owner_read on public.proof_events;
create policy proof_events_owner_read on public.proof_events for select using (
  public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
drop policy if exists proof_events_admin_write on public.proof_events;
create policy proof_events_admin_write on public.proof_events for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists order_events_owner_read on public.order_events;
create policy order_events_owner_read on public.order_events for select using (
  public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
drop policy if exists order_events_admin_write on public.order_events;
create policy order_events_admin_write on public.order_events for all using (public.is_admin()) with check (public.is_admin());

-- production files and the email log: administrators only. Customers never see these.
drop policy if exists production_files_admin on public.production_files;
create policy production_files_admin on public.production_files for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists email_log_admin on public.email_log;
create policy email_log_admin on public.email_log for all using (public.is_admin()) with check (public.is_admin());

-- ---------- storage --------------------------------------------------
-- artwork    : private. Customer uploads (logos, finished artwork, CSV) under <user id>/...
-- proofs     : private. Server-rendered proof previews; served to the owner via signed URLs.
-- production : private. Print-ready output; administrators only.
-- gallery    : public. Photos of finished work.
insert into storage.buckets (id, name, public) values
  ('artwork', 'artwork', false),
  ('proofs', 'proofs', false),
  ('production', 'production', false),
  ('gallery', 'gallery', true)
on conflict (id) do nothing;

drop policy if exists artwork_owner_insert on storage.objects;
create policy artwork_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'artwork' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists artwork_owner_read on storage.objects;
create policy artwork_owner_read on storage.objects for select to authenticated
  using (bucket_id = 'artwork' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists artwork_owner_delete on storage.objects;
create policy artwork_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'artwork' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists production_admin on storage.objects;
create policy production_admin on storage.objects for all to authenticated
  using (bucket_id in ('production', 'proofs') and public.is_admin())
  with check (bucket_id in ('production', 'proofs') and public.is_admin());

drop policy if exists gallery_public_read on storage.objects;
create policy gallery_public_read on storage.objects for select using (bucket_id = 'gallery');
drop policy if exists gallery_admin_write on storage.objects;
create policy gallery_admin_write on storage.objects for all to authenticated
  using (bucket_id = 'gallery' and public.is_admin()) with check (bucket_id = 'gallery' and public.is_admin());

-- ---------- reporting view (admin) ----------------------------------
create or replace view public.report_division_throughput
with (security_invoker = true) as
select oi.division_slug,
       count(distinct oi.order_id) as orders,
       sum(oi.quantity) as units,
       sum(oi.line_total) as revenue
from public.order_items oi
join public.orders o on o.id = oi.order_id
where o.payment_status = 'paid'
group by oi.division_slug;
