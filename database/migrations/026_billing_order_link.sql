-- A bill (Console → Billing) can name the order it is for. Finance then counts
-- the bill in that order's place, and money already recorded against the order
-- is not counted twice. Nullable: a bill can still stand on its own.
alter table public.billing_invoices add column if not exists order_id uuid null;
create index if not exists billing_invoices_order_id_idx on public.billing_invoices (order_id);
