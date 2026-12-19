-- ============================================================================
-- 024 - Net banking details on the billing PDF
--
-- billing_settings gains the bank transfer details (NEFT / IMPS / RTGS) the
-- invoice prints below the UPI ID: bank name, account holder, account number,
-- IFSC. All optional; the PDF prints them only when the bank, the account
-- number and the IFSC are all set. Edited in Console > Billing > Settings.
--
-- After 023. Supabase Dashboard -> SQL Editor -> paste -> Run, or
--   psql -X -v ON_ERROR_STOP=1 -f database/migrations/024_billing_bank.sql
-- One transaction. Safe to re-run. Run it before deploying the API that
-- saves these fields. Undo: database/rollbacks/024_billing_bank_down.sql
-- ============================================================================

begin;

alter table billing_settings add column if not exists bank_name      text;
alter table billing_settings add column if not exists account_holder text;
alter table billing_settings add column if not exists account_number text;
alter table billing_settings add column if not exists ifsc           text;

commit;
