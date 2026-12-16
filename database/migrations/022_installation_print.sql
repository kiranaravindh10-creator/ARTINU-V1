-- ============================================================================
-- ARTINU — the print behind each installation: its size and which way it hangs.
--
-- ── What it changes ─────────────────────────────────────────────────────────
--
-- Additive only. Two new, nullable columns on location_installations (added by
-- 020); no existing row, column or policy changes.
--
--   print_size         'A4' or 'A3': the size the photograph was printed and
--                      framed at. Null on installations recorded before this.
--   frame_orientation  'portrait' or 'landscape': which way the frame hangs,
--                      chosen in Console -> ARTINU in Spaces. Null means "as
--                      the photograph itself is", which is what every
--                      installation recorded before this did.
--
-- ── Running it ─────────────────────────────────────────────────────────────
--
--   After 020 (it alters 020's table). Supabase Dashboard -> SQL Editor ->
--   paste -> Run, or
--   psql -X -v ON_ERROR_STOP=1 -f database/migrations/022_installation_print.sql
--
-- One transaction: any error and nothing changes. Safe to re-run.
--
-- Apply it BEFORE the API that writes these columns goes live: that API sends
-- print_size and frame_orientation when an installation is saved, and Postgres
-- refuses columns that do not exist. Reading is unaffected either way.
-- ============================================================================

begin;

alter table location_installations
  add column if not exists print_size text,
  add column if not exists frame_orientation text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'location_installations_print_size_check') then
    alter table location_installations
      add constraint location_installations_print_size_check
      check (print_size is null or print_size in ('A4', 'A3'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'location_installations_frame_orientation_check') then
    alter table location_installations
      add constraint location_installations_frame_orientation_check
      check (frame_orientation is null or frame_orientation in ('portrait', 'landscape'));
  end if;
end $$;

notify pgrst, 'reload schema';

commit;

-- ── Checklist ───────────────────────────────────────────────────────────────
-- Every row should read true.

select 'print_size column' as check, exists (
  select 1 from information_schema.columns
  where table_name = 'location_installations' and column_name = 'print_size'
) as ok
union all
select 'frame_orientation column', exists (
  select 1 from information_schema.columns
  where table_name = 'location_installations' and column_name = 'frame_orientation'
)
union all
select 'print size is A4 or A3', exists (
  select 1 from pg_constraint where conname = 'location_installations_print_size_check'
)
union all
select 'orientation is portrait or landscape', exists (
  select 1 from pg_constraint where conname = 'location_installations_frame_orientation_check'
);
