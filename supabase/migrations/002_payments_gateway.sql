-- Payment gateway references (Razorpay test/live mode). Safe to re-run.
alter table public.orders add column if not exists gateway text;
alter table public.orders add column if not exists gateway_order_id text;
alter table public.orders add column if not exists gateway_payment_id text;
create index if not exists orders_gateway_order_idx on public.orders (gateway_order_id);
