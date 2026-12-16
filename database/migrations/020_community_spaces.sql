-- ============================================================================
-- ARTINU — Community, discovery, the Explore map and ARTINU in Spaces.
--
-- ── What it changes ─────────────────────────────────────────────────────────
--
-- Additive only. No existing row is rewritten or deleted and no existing
-- column changes type or nullability.
--
--   artworks.latitude / longitude   where a photograph was taken, for the map.
--                                   Nullable; both or neither.
--   artwork_appreciations           APPRECIATE - by an account or, signed out,
--                                   by a browser. Only HMACs of the visitor id
--                                   and the IP are stored, never either value.
--   artwork_comments                comments; written by accounts, hideable by
--                                   moderators, never edited by them.
--   locations                       physical ARTINU spaces (cafes, offices,
--                                   homes...) on the map and in ARTINU in
--                                   Spaces; optionally linked to the private
--                                   `spaces` record and the homepage `cafes`
--                                   card.
--   location_installations          which existing photograph hangs where. It
--                                   references the artwork row - nothing is
--                                   copied - and its history is the audit log.
--   community_themes                weekly photography themes.
--   theme_submissions               a photographer's photograph entered in one.
--   profile_visits                  one row per visitor per profile per day,
--                                   so "profile visits" counts people, not
--                                   reloads.
--
--   Seeded once: the Nib & Nosh Cafe location with the verified address and
--   coordinates, linked to its existing collaboration card and space when they
--   exist (matched by name), and six example themes as DRAFTS - nothing is
--   published or claimed to be installed anywhere.
--
-- ── Running it ─────────────────────────────────────────────────────────────
--
--   After 016-019. Supabase Dashboard -> SQL Editor -> paste -> Run, or
--   psql -X -v ON_ERROR_STOP=1 -f database/migrations/020_community_spaces.sql
--
-- One transaction: any error and nothing changes. Safe to re-run.
-- ============================================================================

begin;

-- ── Photographs on the map ──────────────────────────────────────────────────

alter table artworks add column if not exists latitude  double precision;
alter table artworks add column if not exists longitude double precision;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'artworks_coordinates_check') then
    -- Both or neither. Spelled out with IS NOT NULL: "null between ..." is
    -- unknown, and a CHECK that evaluates to unknown passes.
    alter table artworks
      add constraint artworks_coordinates_check check (
        (latitude is null and longitude is null)
        or (
          latitude is not null and longitude is not null
          and latitude between -90 and 90 and longitude between -180 and 180
        )
      );
  end if;
end $$;

-- The map reads only photographs that have a pin.
create index if not exists artworks_coordinates_idx
  on artworks (latitude, longitude)
  where latitude is not null and status = 'approved';

-- ── Appreciate ──────────────────────────────────────────────────────────────

create table if not exists artwork_appreciations (
  id            uuid primary key default gen_random_uuid(),
  artwork_id    uuid not null references artworks (id) on delete cascade,
  -- An account's appreciation. Null when a signed-out visitor appreciated.
  user_id       uuid references users (id) on delete cascade,
  -- HMAC-SHA256 of the browser's random visitor id. Kept when a visitor later
  -- signs in and the appreciation becomes theirs, so it is never counted twice.
  visitor_hash  text,
  -- HMAC-SHA256 of the IP, for the per-network caps. Never the IP itself.
  ip_hash       text,
  created_at    timestamptz not null default now(),

  constraint artwork_appreciations_who_check check (user_id is not null or visitor_hash is not null)
);

-- Duplicate protection lives here, not in the API: one appreciation per
-- account and one per browser, per photograph.
create unique index if not exists artwork_appreciations_user_key
  on artwork_appreciations (artwork_id, user_id) where user_id is not null;
create unique index if not exists artwork_appreciations_visitor_key
  on artwork_appreciations (artwork_id, visitor_hash) where visitor_hash is not null;
create index if not exists artwork_appreciations_artwork_idx on artwork_appreciations (artwork_id);
create index if not exists artwork_appreciations_ip_idx
  on artwork_appreciations (ip_hash, created_at desc) where ip_hash is not null;
create index if not exists artwork_appreciations_created_idx on artwork_appreciations (created_at desc);
create index if not exists artwork_appreciations_account_idx
  on artwork_appreciations (user_id) where user_id is not null;

-- ── Comments ────────────────────────────────────────────────────────────────

create table if not exists artwork_comments (
  id          uuid primary key default gen_random_uuid(),
  artwork_id  uuid not null references artworks (id) on delete cascade,
  user_id     uuid not null references users (id) on delete cascade,
  body        text not null,
  status      text not null default 'visible',
  hidden_by   uuid references users (id) on delete set null,
  hidden_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint artwork_comments_body_check check (char_length(btrim(body)) between 1 and 1000),
  constraint artwork_comments_status_check check (status in ('visible', 'hidden'))
);

create index if not exists artwork_comments_artwork_idx on artwork_comments (artwork_id, created_at desc);
create index if not exists artwork_comments_user_idx on artwork_comments (user_id, created_at desc);

-- ── Physical ARTINU locations ───────────────────────────────────────────────

create table if not exists locations (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null,
  name           text not null,
  category       text not null,
  address_line1  text not null,
  address_line2  text,
  city           text not null,
  state          text,
  pin            text,
  country        text not null default 'India',
  latitude       double precision not null,
  longitude      double precision not null,
  logo_url       text,
  cover_url      text,
  -- Photographs of the space itself and the frames on its walls - pictures OF
  -- the installation, distinct from the artwork records it displays.
  photo_urls     text[] not null default '{}',
  description    text,
  phone          text,
  email          text,
  website_url    text,
  maps_url       text,
  status         text not null default 'active',
  -- The private business record and the homepage collaboration card, when the
  -- location has them. A location needs neither.
  space_id       uuid references spaces (id) on delete set null,
  cafe_id        uuid references cafes (id) on delete set null,
  -- The branch that looks after it; a manager edits only their branch's.
  branch         text,
  created_by     uuid references users (id) on delete set null,
  updated_by     uuid references users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint locations_category_check check (category in ('cafe', 'restaurant', 'home', 'office', 'hotel', 'other')),
  constraint locations_status_check check (status in ('active', 'inactive')),
  constraint locations_latitude_check check (latitude between -90 and 90),
  constraint locations_longitude_check check (longitude between -180 and 180)
);

create unique index if not exists locations_slug_key on locations (slug);
create index if not exists locations_status_idx on locations (status);
create index if not exists locations_city_idx on locations (lower(city));

-- ── Photographs installed in locations ──────────────────────────────────────

create table if not exists location_installations (
  id            uuid primary key default gen_random_uuid(),
  -- Restrict: a location with installation history is deactivated, not deleted.
  location_id   uuid not null references locations (id) on delete restrict,
  artwork_id    uuid not null references artworks (id) on delete cascade,
  state         text not null default 'draft',
  installed_at  date,
  removed_at    date,
  placement     text,
  frame_style   text,
  notes         text,
  -- The order the print was delivered under, when there is one.
  order_id      uuid references orders (id) on delete set null,
  created_by    uuid references users (id) on delete set null,
  updated_by    uuid references users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint location_installations_state_check check (state in ('draft', 'active', 'removed')),
  constraint location_installations_dates_check
    check (removed_at is null or installed_at is null or removed_at >= installed_at)
);

-- A photograph hangs once per location at a time; after removal it may return.
create unique index if not exists location_installations_current_key
  on location_installations (location_id, artwork_id) where state in ('draft', 'active');
create index if not exists location_installations_location_idx on location_installations (location_id, state);
create index if not exists location_installations_artwork_idx on location_installations (artwork_id);

-- ── Weekly themes ───────────────────────────────────────────────────────────

create table if not exists community_themes (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null,
  title        text not null,
  description  text,
  cover_url    text,
  starts_on    date,
  ends_on      date,
  status       text not null default 'draft',
  created_by   uuid references users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint community_themes_status_check check (status in ('draft', 'published', 'archived')),
  constraint community_themes_dates_check check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create unique index if not exists community_themes_slug_key on community_themes (slug);
create index if not exists community_themes_status_idx on community_themes (status, starts_on);

create table if not exists theme_submissions (
  id          uuid primary key default gen_random_uuid(),
  theme_id    uuid not null references community_themes (id) on delete cascade,
  artwork_id  uuid not null references artworks (id) on delete cascade,
  user_id     uuid not null references users (id) on delete cascade,
  note        text,
  created_at  timestamptz not null default now()
);

create unique index if not exists theme_submissions_theme_artwork_key on theme_submissions (theme_id, artwork_id);
create index if not exists theme_submissions_user_idx on theme_submissions (user_id);

-- ── Profile visits ──────────────────────────────────────────────────────────

create table if not exists profile_visits (
  id            uuid primary key default gen_random_uuid(),
  artist_id     uuid not null references users (id) on delete cascade,
  -- HMAC of the visitor id, or of the account id when signed in.
  visitor_hash  text not null,
  visited_on    date not null default current_date,
  created_at    timestamptz not null default now()
);

create unique index if not exists profile_visits_daily_key on profile_visits (artist_id, visitor_hash, visited_on);
create index if not exists profile_visits_artist_idx on profile_visits (artist_id, visited_on desc);

-- ── Row level security ──────────────────────────────────────────────────────
-- Same rule as every other table: the API uses the service-role key and does
-- its own authorisation; nothing is readable with the anon key.

alter table artwork_appreciations  enable row level security;
alter table artwork_comments       enable row level security;
alter table locations              enable row level security;
alter table location_installations enable row level security;
alter table community_themes       enable row level security;
alter table theme_submissions      enable row level security;
alter table profile_visits         enable row level security;

-- ── Seed: Nib & Nosh Cafe (verified details) ────────────────────────────────
-- Linked to its homepage collaboration card and its space when they exist; the
-- card's photograph is its cover, and the site's own photographs of the cafe
-- and its six installed frames are its on-site photographs. No artwork
-- installation record is created: which photographs hang there is not on record.

insert into locations (
  slug, name, category, address_line1, address_line2, city, state, pin, country,
  latitude, longitude, phone, website_url, maps_url, description, cover_url, photo_urls, cafe_id, space_id, status
)
select
  'nib-and-nosh-cafe',
  'Nib & Nosh Cafe',
  'cafe',
  'No. 59, 13, 19th Main Road',
  '2nd Block, Rajajinagar',
  'Bengaluru',
  'Karnataka',
  '560010',
  'India',
  12.99553,
  77.55145,
  '+91 99860 88681',
  'https://www.nibandnoshcafe.com/',
  'https://www.google.com/maps/search/?api=1&query=12.99553,77.55145',
  (select nullif(btrim(c.description), '') from cafes c where c.name ilike 'nib%nosh%' order by c.created_at limit 1),
  coalesce(
    (select c.photo_url from cafes c where c.name ilike 'nib%nosh%' order by c.created_at limit 1),
    '/image/partners/nib-and-nosh-card-1024.webp'
  ),
  -- The site's own photographs of the cafe and the six installed frames.
  array[
    '/image/partners/nib-and-nosh-frame-1-1024.webp', '/image/partners/nib-and-nosh-frame-2-1024.webp',
    '/image/partners/nib-and-nosh-frame-3-1024.webp', '/image/partners/nib-and-nosh-frame-4-1024.webp',
    '/image/partners/nib-and-nosh-frame-5-1024.webp', '/image/partners/nib-and-nosh-frame-6-1024.webp',
    '/image/partners/nib-and-nosh-interior-1-1024.webp', '/image/partners/nib-and-nosh-interior-2-1024.webp'
  ],
  (select c.id from cafes c where c.name ilike 'nib%nosh%' order by c.created_at limit 1),
  (select s.id from spaces s where s.name ilike 'nib%nosh%' order by s.created_at limit 1),
  'active'
where not exists (select 1 from locations where slug = 'nib-and-nosh-cafe');

-- ── Seed: example themes, as drafts ─────────────────────────────────────────

insert into community_themes (slug, title, description, status) values
  ('through-my-lens',         'Through My Lens',         'The way you see the world - one photograph that could only be yours.', 'draft'),
  ('bangalore-streets',       'Bangalore Streets',       'The city at walking pace: corners, markets, the light on a familiar road.', 'draft'),
  ('architecture-in-focus',   'Architecture in Focus',   'Lines, forms and the spaces people build to live and work in.', 'draft'),
  ('nature-without-filters',  'Nature Without Filters',  'Landscapes, plants and creatures, exactly as they were.', 'draft'),
  ('colours-of-india',        'Colours of India',        'Festivals, fabrics, food and walls - colour as it is lived here.', 'draft'),
  ('everyday-stories',        'Everyday Stories',        'Ordinary moments that deserve a frame.', 'draft')
on conflict (slug) do nothing;

-- PostgREST caches the schema; new tables and columns are invisible to the API
-- until it reloads.
notify pgrst, 'reload schema';

commit;

-- ── Checklist: every object above, read back (changes nothing) ─────────────
select object, present from (
  select 'artworks.latitude' as object, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'artworks' and column_name = 'latitude') as present
  union all select 'artworks.longitude', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'artworks' and column_name = 'longitude')
  union all select 'artwork_appreciations (table)', exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'artwork_appreciations')
  union all select 'artwork_appreciations unique per account', exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'artwork_appreciations_user_key')
  union all select 'artwork_appreciations unique per browser', exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'artwork_appreciations_visitor_key')
  union all select 'artwork_comments (table)', exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'artwork_comments')
  union all select 'locations (table)', exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'locations')
  union all select 'location_installations (table)', exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'location_installations')
  union all select 'community_themes (table)', exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'community_themes')
  union all select 'theme_submissions (table)', exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'theme_submissions')
  union all select 'profile_visits (table)', exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'profile_visits')
  union all select 'Nib & Nosh Cafe location', exists (select 1 from locations where slug = 'nib-and-nosh-cafe')
  union all select 'Nib & Nosh on-site photographs', exists (select 1 from locations where slug = 'nib-and-nosh-cafe' and cardinality(photo_urls) = 8)
  union all select 'six example themes (drafts)', (select count(*) = 6 from community_themes where slug in ('through-my-lens', 'bangalore-streets', 'architecture-in-focus', 'nature-without-filters', 'colours-of-india', 'everyday-stories'))
  union all select 'row level security on the new tables', (select count(*) = 7 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relrowsecurity and c.relname in ('artwork_appreciations', 'artwork_comments', 'locations', 'location_installations', 'community_themes', 'theme_submissions', 'profile_visits'))
) checklist;
