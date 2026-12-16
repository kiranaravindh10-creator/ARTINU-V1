-- ROLLBACK for 020_community_spaces.sql
--
-- Not part of any deploy. Run only if 020 must be taken out again, and only
-- after a backup.
--
-- DESTRUCTIVE for community data. It deletes every appreciation, comment,
-- location (including the Nib & Nosh Cafe record), installation, weekly theme,
-- theme submission and profile visit, plus the latitude/longitude pinned on
-- photographs. Before 020 none of this existed, so no data from before 020 is
-- touched: 020 only added tables and two empty artworks columns.
--
-- Prefer rolling the CODE back instead. 020 is additive: an older build never
-- reads the new tables or columns, so it runs fine with 020 left in place, and
-- the community data survives for a later redeploy. Use this script only when
-- the schema itself has to go.
--
-- Do NOT run this while code that needs 020 is deployed: the community pages,
-- the Explore map and Appreciate would fail.
--
-- Independent of 021: it can be rolled back with or without 021 applied.

begin;

-- Dependents first: installations reference locations (on delete restrict) and
-- submissions reference themes.
drop table if exists theme_submissions;
drop table if exists location_installations;
drop table if exists profile_visits;
drop table if exists artwork_comments;
drop table if exists artwork_appreciations;
drop table if exists community_themes;
drop table if exists locations;

drop index if exists artworks_coordinates_idx;
alter table artworks drop constraint if exists artworks_coordinates_check;
alter table artworks drop column if exists latitude;
alter table artworks drop column if exists longitude;

notify pgrst, 'reload schema';

commit;

-- Checklist (changes nothing): every row should read false.
select object, present from (
  select 'artworks.latitude' as object, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'artworks' and column_name = 'latitude') as present
  union all select 'artworks.longitude', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'artworks' and column_name = 'longitude')
  union all select 'artwork_appreciations', to_regclass('public.artwork_appreciations') is not null
  union all select 'artwork_comments', to_regclass('public.artwork_comments') is not null
  union all select 'locations', to_regclass('public.locations') is not null
  union all select 'location_installations', to_regclass('public.location_installations') is not null
  union all select 'community_themes', to_regclass('public.community_themes') is not null
  union all select 'theme_submissions', to_regclass('public.theme_submissions') is not null
  union all select 'profile_visits', to_regclass('public.profile_visits') is not null
) checklist;
