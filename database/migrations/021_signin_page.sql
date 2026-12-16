-- ============================================================================
-- ARTINU — the sign-in page's photography, managed from Console.
--
-- ── What it changes ─────────────────────────────────────────────────────────
--
-- Additive only. Two new tables; no existing row, column or policy changes.
--
--   signin_slides          the carousel beside the sign-in form. Each slide
--                          REFERENCES an existing artwork - the photograph is
--                          never copied - with its position, whether it is
--                          shown, and an optional display title and caption.
--                          Deleting the artwork removes its slide.
--   signin_page_settings   one row: the background photograph (an artwork
--                          reference), its overlay darkness and blur, and the
--                          carousel's interval, autoplay, pause-on-hover and
--                          transition. Deleting that artwork clears the choice
--                          and the page falls back to a gallery photograph.
--
-- Who changed what is kept twice: created_by / updated_by on the rows, and an
-- audit_logs entry for every change (written by the API).
--
-- Independent of migration 020 (community): either can be applied first.
--
-- ── Running it ─────────────────────────────────────────────────────────────
--
--   After 016-019. Supabase Dashboard -> SQL Editor -> paste -> Run, or
--   psql -X -v ON_ERROR_STOP=1 -f database/migrations/021_signin_page.sql
--
-- One transaction: any error and nothing changes. Safe to re-run. The API
-- tolerates these tables being absent - the public sign-in page then shows
-- gallery photographs with the default settings - so the order of deploy and
-- migration cannot break sign-in; only the Console section needs them.
-- ============================================================================

begin;

create table if not exists signin_slides (
  id              uuid primary key default gen_random_uuid(),
  artwork_id      uuid not null references artworks (id) on delete cascade,
  position        integer not null default 0,
  is_active       boolean not null default true,
  title_override  text,
  caption         text,
  created_by      uuid references users (id) on delete set null,
  updated_by      uuid references users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint signin_slides_position_check check (position >= 0),
  constraint signin_slides_title_check
    check (title_override is null or char_length(btrim(title_override)) between 1 and 120),
  constraint signin_slides_caption_check check (caption is null or char_length(caption) <= 280)
);

-- One slide per photograph.
create unique index if not exists signin_slides_artwork_key on signin_slides (artwork_id);
create index if not exists signin_slides_active_idx on signin_slides (is_active, position);

create table if not exists signin_page_settings (
  id                     text primary key default 'default',
  background_artwork_id  uuid references artworks (id) on delete set null,
  overlay                integer not null default 45,
  blur                   integer not null default 6,
  interval_seconds       integer not null default 5,
  autoplay               boolean not null default true,
  pause_on_hover         boolean not null default true,
  transition             text not null default 'fade',
  updated_by             uuid references users (id) on delete set null,
  updated_at             timestamptz not null default now(),
  constraint signin_page_settings_singleton check (id = 'default'),
  constraint signin_page_settings_overlay_check check (overlay between 0 and 85),
  constraint signin_page_settings_blur_check check (blur between 0 and 24),
  constraint signin_page_settings_interval_check check (interval_seconds between 3 and 30),
  constraint signin_page_settings_transition_check check (transition in ('fade', 'slide'))
);

-- ── Row level security ──────────────────────────────────────────────────────
-- Same rule as every other table: the API uses the service-role key and does
-- its own authorisation (CEO and manager, by permission); nothing is readable
-- or writable with the anon key. The public sign-in page reads through the API,
-- which returns only active slides of approved photographs.

alter table signin_slides        enable row level security;
alter table signin_page_settings enable row level security;

notify pgrst, 'reload schema';

commit;

-- ── Checklist ───────────────────────────────────────────────────────────────
-- Every row should read true.

select 'signin_slides exists' as check, to_regclass('public.signin_slides') is not null as ok
union all
select 'signin_page_settings exists', to_regclass('public.signin_page_settings') is not null
union all
select 'one slide per artwork', exists (select 1 from pg_indexes where indexname = 'signin_slides_artwork_key')
union all
select 'slides follow their artwork', exists (
  select 1 from pg_constraint
  where conrelid = 'public.signin_slides'::regclass and contype = 'f' and confdeltype = 'c'
)
union all
select 'settings are a single row', exists (
  select 1 from pg_constraint where conname = 'signin_page_settings_singleton'
)
union all
select 'RLS on signin_slides', (select relrowsecurity from pg_class where oid = 'public.signin_slides'::regclass)
union all
select 'RLS on signin_page_settings', (select relrowsecurity from pg_class where oid = 'public.signin_page_settings'::regclass);
