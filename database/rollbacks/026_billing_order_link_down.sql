drop index if exists public.billing_invoices_order_id_idx;
alter table public.billing_invoices drop column if exists order_id;
