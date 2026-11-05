# Community, Discovery & ARTINU in Spaces — development log

Branch: `feature/community-spaces` (from `main` @ c313732). Local commits only —
nothing in this log has been pushed, merged or deployed, and no production data
or environment variable was changed.

## Phase 1 — Codebase audit (2026-11-02)

**Shape.** npm workspaces: `shared` (zod schemas, domain types, the role and
permission maps), `server` (Express + TypeScript run by `tsx`), `client` (Vite +
React 19, Tailwind v4, Radix, framer-motion, react-query, react-router).
Deployed as Render (`npm install`, `npm start`, health `/api/health`) and Vercel
(the static client only - `vercel.json` has no API rewrite; the browser calls
the Render API directly through `VITE_API_URL`, and CORS is locked to
`CLIENT_URL` in production).

**Data.** `server/src/database/table.ts` gives every service one `Table<T>`
interface with two drivers: an in-memory store (seeded demo data, used for
development and every acceptance suite) and Supabase/PostgREST (production).
Adding a table is a `Database` entry plus a name in `TABLE_NAMES`; camelCase
becomes snake_case. A Postgres unique violation surfaces as
`UniqueViolationError`, which is what duplicate-protection relies on.

**Production schema** (read from the 2026-10-31 backup plus 016–019): 37 public
tables. The ones this work builds on:

| Table | What it already does | Reused for |
|---|---|---|
| `artworks` | photographs; `views`, `likes` (= wishlist saves), `featured`, free-text `location` | posts, views, featured, map (new lat/lng) |
| `follows` | photographer follows, unique (user, artist); counts derived, never stored | Discover follow/unfollow, Following feed |
| `wishlists` | saved photographs, unique (user, artwork) | Save / Collections |
| `notifications` | per-user inbox, `type` is free text | appreciation, comment, follower, featured, installation, theme notices |
| `cafes` | homepage collaboration cards (Nib & Nosh is one) | Nib & Nosh cover image, linked from its location |
| `spaces`, `installations` | private business records; installations hang off orders | optional link from a public location |
| `audit_logs` | append-only (017 trigger) | installation history |
| `ui_content` | homepage content, featured artists list | featured photographer rotation |

**Auth and permissions.** JWT bearer tokens; `attachUser` on every request.
Roles: guest, space_owner, artist, ceo, manager, accounts, operations, it_team.
`ROLE_MODULES` (which Console sections) and `ROLE_PERMISSIONS` (which actions)
live in `shared` and are read by both the API guards (`requireModule`,
`requirePermission`) and the Console — one map, so they cannot drift.

**Images.** Photographs are on Supabase Storage with WebP variants
(`imageVariants`, 400 / 1600 px). Cloudinary appears only in `.env.example`;
the storage driver in production is Supabase, so nothing here touches it.

**Design system.** Tokens in `client/src/styles/globals.css`: canvas/sand
neutrals, ink text, a single bronze accent, Playfair Display + Inter,
`shadow-frame`. Primitives: `Photo`, `FramedPhoto`, `PrintPlate`, `Button`
variants, `StatTile`, `TrendChart`/`RankBars`/`DonutRing`, `Reveal`/`Stagger`.

**Testing.** No lint or unit-test runner exists. Quality gates are
`npm run typecheck`, the client build, and the acceptance suites in `scripts/`
run against an isolated in-memory API. Migrations are validated in PGlite.

**Hazard noted.** The root `.env` points at the PRODUCTION Supabase project
(read-only mode on). Every server started during this work uses the isolated
in-memory recipe (blank Supabase variables, `DATA_DRIVER=memory`), and no
migration in this branch has been run against production.

## Decisions

- **Appreciate is its own table**, not the existing `likes` counter (that one
  counts wishlist saves). Counts are derived from rows, the project's rule for
  follower totals; uniqueness is enforced by the database.
- **Anonymous appreciation**: the browser keeps a random visitor id; the server
  stores only an HMAC of it and of the IP, never either value. Duplicates are
  blocked by unique indexes; inflation by per-IP caps and a burst limit that
  applies in every environment.
- **Comments need an account.** Reading is public; writing is signed-in only —
  the cheapest effective spam control, and comments carry a name.
- **Locations are a new public entity** (`locations`), optionally linked to the
  private `spaces` record and the homepage `cafes` card. Installations shown in
  ARTINU in Spaces are a new table that references the existing photograph —
  never a copy of it — and their history is the audit log.
- **Messages** are out of scope for this run (no requirements beyond a sidebar
  entry); shown as "coming soon", not faked.

## Phase 2 — Schema and API (b849ac0)

- `database/migrations/020_community_spaces.sql`: one transaction, additive,
  safe to re-run. `artworks.latitude/longitude` (both or neither) and seven new
  tables - `artwork_appreciations`, `artwork_comments`, `locations`,
  `location_installations`, `community_themes`, `theme_submissions`,
  `profile_visits` - with foreign keys, unique and lookup indexes, and RLS on
  (nothing readable with the anon key, as for every other table). Seeds the Nib
  & Nosh location with the verified details, and six example themes as drafts.
- The in-memory driver now enforces the same unique indexes (`UniqueRule` in
  `table.ts`, `MEMORY_UNIQUE_RULES` in `db.ts`), so duplicate protection is
  tested locally the way Postgres will enforce it.
- Services: `community` (feed, appreciation, comments, visits, activity),
  `community-discovery`, `community-themes`, `community-insights`, `location`
  (map, locations, installations). Routes: `/api/community/*` (public, sign-in
  optional) and `/api/admin/{locations,installations,community}` (module and
  permission guarded).
- Permissions: `locations.manage`, `locations.delete`, `installations.manage`,
  `community.manage`, `community.moderate`, `community.insights`. Managers get
  all but `locations.delete` and `community.insights`, and without
  `branches.view_all` they see and edit only their branch's locations and
  installations; the CEO gets all.
- Notifications: appreciation (by name for accounts, milestones for anonymous
  visitors), comment, new follower, featured photographer, installation
  published, theme published.

## Phase 3 — Acceptance suite (a6aeeab)

`scripts/community-check.mjs`: 116 checks against an isolated in-memory API -
feed tabs and paging; anonymous and signed-in appreciation (duplicates, caps,
burst limit, claiming the browser's anonymous appreciation on sign-in);
comments and moderation; discovery; map and place search; locations and
installations (permissions, branch scope, safe delete); themes and entries;
insights; and that private photographs and private fields never leak. It
refuses to run against a Supabase data driver.

## Phase 4 — Community UI (f6f6e3f)

Three-column `/community` (side navigation, feed, sidebar; a bottom bar on
phones): the five feed tabs, the post page, Discover, Explore Through Frames
(Leaflet + OpenStreetMap, ARTINU markers, clustering, search, category filter,
previews with APPRECIATE), ARTINU in Spaces (framed gallery, four layouts),
themes, Collections (saved photographs) and My Activity. Public pages
`/in-spaces` and `/in-spaces/:slug`.

## Phase 5 — Console and Studio (ad84e3d)

Console "Spaces & community": Locations (map picker, address lookup, logo,
cover and on-site photo uploads, coverage map), ARTINU in Spaces (five-step
installation wizard; edit, move, change photograph, remove; history), Community
(themes, comment moderation) and Community insights. Studio: Insights, and a
link to the community.

## Phase 6 — Migration validation (563cdc7)

Migration 020 was run in PGlite (PostgreSQL 18), on a fresh schema and on a
restored copy of the 2026-10-31 production backup with 016–019 applied: 24/24
checks on both, the migration's own checklist 15/15 on the copy, and none of the
copy's 1,082 existing rows in 32 tables changed. Nib & Nosh linked to the real
café card and space record. Found and fixed: the coordinates CHECK accepted a
latitude without a longitude (NULL BETWEEN … is unknown, and a CHECK passes on
unknown).

## Phase 7 — Integration (cd150a9, 930f7c6)

- APPRECIATE on the gallery's own photograph page, signed out too.
- Artist profiles record a visit for the photographer's Insights.
- Studio's edit dialog pins, moves or removes a photograph on the map.
- `npm run backfill:coordinates --workspace server`: a dry run by default; pins
  approved photographs only where the lookup finds the place they already name.

Browser walk-throughs (puppeteer against the isolated API and Vite) found three
defects the API suite cannot see. All are fixed:

1. Appreciate and the profile visit posted a JSON `null` body, which the API's
   strict JSON parser rejects, so **every Appreciate click failed in the
   browser**. They now send no body, like the app's other bodiless POSTs.
2. After appreciating, going back to the feed or a gallery page within the
   cache window showed the state from before the click. A settled appreciation
   is now written into every cached copy of the photograph. A negative control
   (the fix disabled) fails the same check, so the check is real.
3. A moved map pin read as "Save 2 changes".

## Phase 8 — Verification (2026-11-03)

| Gate | Result |
|---|---|
| `npm run typecheck` (shared, server, client, edge) | pass |
| `npm run build --workspace client` | pass; entry chunk 374,914 B (`main`: 364,551 B) |
| Community suite | 116/116 |
| Console, e2e, read-only, branch, metadata, welcome suites | 324/324, 53/53, 46/46, 41/41, 35/35, 29/29 |
| Migration 020 in PGlite (fresh schema; production copy) | 24/24; 24/24 |
| Browser walk-throughs | wizard and gallery 9/9, cache 3/3, Studio pin 5/5 |
| Screenshots at 1440 px and 390 px | no horizontal overflow, no errors |

The repository has no linter or unit-test runner, and none was added.

## Outstanding

- Migration 020 is not applied to production, and the code must not be deployed
  before it is (order in `DEVELOPMENT_REPORT.md`).
- Messages are not built (shown as "Soon").
- Collections are the existing saved photographs; named collections are not
  built.
- No staff action features an individual photograph, so "featured" notices
  go to featured photographers only.
- Nib & Nosh's official logo is not in the project, so its marker is a
  monogram until one is uploaded in Console → Locations. It shows no
  installations until staff record the real ones.

## Phase 9 — Integration pass (2026-11-05, uncommitted on top of ae53bd7)

- **Two lines of work, combined.** The sign-in redesign and Sign-in Page
  Manager had been built uncommitted on `feature/auth-redesign` (from `main`),
  so the app being run had no community at all. They were stashed
  (`stash@{0}`, kept), applied here, and seven overlapping files were
  resolved by hand keeping both sides. The eight commits are untouched.
- **Sign-in as one composition.** One container owns the corners, the
  clipping and the shadow; the carousel runs flush to its top, right and
  bottom; from a tablet up the container is the viewport less a margin, so
  the page never scrolls (long forms scroll in their own half). Measured at
  seven sizes: 33/33.
- **The community inside the Studio.** The same pages are mounted at
  `/studio/community/*`; a base-path context keeps their links in the
  Studio; the rail gains Community, Discover Photographers, Explore Map,
  ARTINU in Spaces, My Activity and Settings (the account page on its
  settings pane) and scrolls when a window is too short.
- **Fixed:** the Console coverage map stayed on its opening view of India
  under React's development double-mount (a flag survived the removed map).
- **Verified:** 8 API suites 712/712 · platform walk-through 41/41 · Sign-in
  Page Manager 29/29 · authentication 18/18 · migrations 020 + 021 42/42
  (fresh schema and production copy, 0 of 1,100 rows changed) · typecheck and
  build pass. A read-only catalog query found neither migration in production.
