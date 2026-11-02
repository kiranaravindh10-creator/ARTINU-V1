# Community, Discovery & ARTINU in Spaces — development log

Branch: `feature/community-spaces` (from `main` @ c313732). Local commits only —
nothing in this log has been pushed, merged or deployed, and no production data
or environment variable was changed.

## Phase 1 — Codebase audit (2026-11-02)

**Shape.** npm workspaces: `shared` (zod schemas, domain types, the role and
permission maps), `server` (Express + TypeScript run by `tsx`), `client` (Vite +
React 18, Tailwind v4, Radix, framer-motion, react-query, react-router).
Deployed as Render (`npm install`, `npm start`, health `/api/health`) and Vercel
(static client, `/api/*` rewritten to Render).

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
