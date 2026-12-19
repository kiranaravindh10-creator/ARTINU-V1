-- Undoes 024_billing_bank.sql: the invoice goes back to UPI only.
begin;
alter table billing_settings drop column if exists ifsc;
alter table billing_settings drop column if exists account_number;
alter table billing_settings drop column if exists account_holder;
alter table billing_settings drop column if exists bank_name;
commit;
