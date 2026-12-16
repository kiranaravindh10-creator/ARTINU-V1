-- ============================================================================
-- Rollback for 023_billing.sql. Drops the billing tables and every invoice
-- prepared in Console > Billing. Take a backup first if any invoice matters.
-- ============================================================================

begin;

drop table if exists billing_invoices;
drop table if exists billing_settings;

notify pgrst, 'reload schema';

commit;
