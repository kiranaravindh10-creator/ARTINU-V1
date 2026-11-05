-- ROLLBACK for 021_signin_page.sql
--
-- Not part of any deploy. Run only if 021 must be taken out again, and only
-- after a backup.
--
-- What it removes: the sign-in carousel slides and the sign-in page settings
-- chosen in Console -> Sign-in Page Manager. Nothing else: 021 only added these
-- two tables and touched no existing row.
--
-- Prefer rolling the CODE back instead. The API tolerates these tables being
-- present or absent: with them gone, the sign-in page falls back to gallery
-- photographs and the manager reports that the tables are missing. So an older
-- build runs fine with 021 left in place, and nothing has to be dropped.
--
-- Independent of 020: it can be rolled back with or without 020 applied.

begin;

drop table if exists signin_slides;
drop table if exists signin_page_settings;

notify pgrst, 'reload schema';

commit;

-- Checklist (changes nothing): both should read false.
select 'signin_slides' as object, to_regclass('public.signin_slides') is not null as present
union all
select 'signin_page_settings', to_regclass('public.signin_page_settings') is not null;
