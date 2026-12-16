-- ============================================================================
-- ARTINU — Billing: invoices prepared by hand in Console.
--
-- ── What it changes ─────────────────────────────────────────────────────────
--
-- Additive only. Two new tables; no existing row, column or policy changes.
--
--   billing_invoices   one row per invoice prepared in Console > Billing: the
--                      number (ARTBLR + month + year + running number), who it
--                      is billed to (a copy, so the invoice keeps reading the
--                      same if the client record changes), the plan, the dates,
--                      the lines with each photograph's ID, the totals, and
--                      whether it is unpaid, paid or cancelled. A number is
--                      never reused: an invoice is cancelled, never deleted.
--   billing_settings   one row: what the PDF prints about ARTINU (city line,
--                      email, website, phone, UPI ID, signatory) and the next
--                      running number.
--
-- Nothing here touches orders, payments, invoices or the Finance register:
-- the invoices issued from orders are unchanged.
--
-- ── Running it ─────────────────────────────────────────────────────────────
--
--   After 017 (clients). Supabase Dashboard -> SQL Editor -> paste -> Run, or
--   psql -X -v ON_ERROR_STOP=1 -f database/migrations/023_billing.sql
--
-- One transaction: any error and nothing changes. Safe to re-run. Only the
-- Console > Billing section reads these tables, so the deploy and this
-- migration can go in either order without breaking anything else.
-- ============================================================================

begin;

create table if not exists billing_invoices (
  id                uuid primary key default gen_random_uuid(),
  number            text not null,
  sequence          integer not null,
  branch_code       text not null,
  client_id         uuid references clients (id) on delete set null,
  bill_to           jsonb not null,
  plan              text,
  invoice_date      date not null,
  due_date          date,
  installed_on      date,
  lines             jsonb not null default '[]'::jsonb,
  subtotal          numeric(12,2) not null default 0,
  discount          numeric(12,2) not null default 0,
  total             numeric(12,2) not null default 0,
  status            text not null default 'unpaid',
  paid_at           date,
  payment_method    text,
  payment_note      text,
  cancelled_at      timestamptz,
  cancel_reason     text,
  include_letter    boolean not null default true,
  include_terms     boolean not null default false,
  notes             text,
  created_by        uuid references users (id) on delete set null,
  created_by_email  text,
  updated_by        uuid references users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint billing_invoices_status_check check (status in ('unpaid', 'paid', 'cancelled')),
  constraint billing_invoices_method_check
    check (payment_method is null or payment_method in ('upi', 'bank_transfer', 'cash', 'cheque', 'other')),
  constraint billing_invoices_money_check check (subtotal >= 0 and discount >= 0 and total >= 0 and discount <= subtotal),
  constraint billing_invoices_dates_check check (due_date is null or due_date >= invoice_date),
  constraint billing_invoices_lines_check check (jsonb_typeof(lines) = 'array'),
  constraint billing_invoices_sequence_check check (sequence > 0)
);

-- A number, and a running number within a branch series, are each used once.
create unique index if not exists billing_invoices_number_key on billing_invoices (number);
create unique index if not exists billing_invoices_sequence_key on billing_invoices (branch_code, sequence);
create index if not exists billing_invoices_date_idx on billing_invoices (invoice_date desc);
create index if not exists billing_invoices_client_idx on billing_invoices (client_id);
create index if not exists billing_invoices_status_idx on billing_invoices (status);

create table if not exists billing_settings (
  id               text primary key default 'default',
  prefix           text not null default 'ART',
  branch_code      text not null default 'BLR',
  next_sequence    integer not null default 10058,
  city_line        text not null default 'Bengaluru, Karnataka',
  email            text not null default 'hello@artinu.in',
  website          text not null default 'artinu.in',
  phone            text not null default '',
  upi_id           text,
  payee_name       text not null default 'ARTINU',
  due_days         integer not null default 0,
  signatory_name   text not null default 'S R Kiran Aravindh',
  signatory_title  text not null default 'Founder, ARTINU',
  updated_by       uuid references users (id) on delete set null,
  updated_at       timestamptz,
  constraint billing_settings_singleton check (id = 'default'),
  constraint billing_settings_sequence_check check (next_sequence > 0),
  constraint billing_settings_due_days_check check (due_days between 0 and 90)
);

-- ── Row level security ──────────────────────────────────────────────────────
-- Same rule as every other table: the API uses the service-role key and does
-- its own authorisation (CEO, manager and accounts, by permission); nothing is
-- readable or writable with the anon key.

alter table billing_invoices enable row level security;
alter table billing_settings enable row level security;

notify pgrst, 'reload schema';

commit;

-- ── Checklist ───────────────────────────────────────────────────────────────
-- Every row should read true.

select 'billing_invoices exists' as check, to_regclass('public.billing_invoices') is not null as ok
union all
select 'billing_settings exists', to_regclass('public.billing_settings') is not null
union all
select 'one invoice per number', exists (select 1 from pg_indexes where indexname = 'billing_invoices_number_key')
union all
select 'one invoice per running number', exists (select 1 from pg_indexes where indexname = 'billing_invoices_sequence_key')
union all
select 'RLS on billing_invoices', (select relrowsecurity from pg_class where oid = 'public.billing_invoices'::regclass)
union all
select 'RLS on billing_settings', (select relrowsecurity from pg_class where oid = 'public.billing_settings'::regclass);
