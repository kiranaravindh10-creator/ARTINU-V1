-- ROLLBACK for 022_installation_print.sql
--
-- Not part of any deploy. Run only if 022 must be taken out again, and only
-- after a backup, and only with an API build that does not write these columns
-- (any build before 022's): the newer API sends them on every save.
--
-- What it removes: the print size and frame orientation recorded for each
-- installation. Nothing else: 022 only added these two columns.

begin;

alter table location_installations
  drop constraint if exists location_installations_print_size_check,
  drop constraint if exists location_installations_frame_orientation_check,
  drop column if exists print_size,
  drop column if exists frame_orientation;

notify pgrst, 'reload schema';

commit;

-- Checklist (changes nothing): both should read false.
select 'print_size' as column_name, exists (
  select 1 from information_schema.columns
  where table_name = 'location_installations' and column_name = 'print_size'
) as present
union all
select 'frame_orientation', exists (
  select 1 from information_schema.columns
  where table_name = 'location_installations' and column_name = 'frame_orientation'
);
