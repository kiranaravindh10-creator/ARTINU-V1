# Development report — ARTINU platform: sign-in, community and spatial gallery

**Updated:** 5 November 2026 · **Branch:** `feature/community-spaces`. Its 8 commits (up to `ae53bd7`) are untouched, and this pass sits on top of them as **uncommitted** changes.

> **Nothing was pushed, merged or deployed.** No production data, schema or
> environment variable was changed. **Migrations 020 and 021 are not applied to
> production.** A read-only check on 5 November confirmed that none of their
> tables exist there. The code must not be deployed before 020 is applied (see
> [Deploying](#deploying-only-with-your-authorisation)).

| | |
|---|---|
| This pass | **Combined the two lines of work.** The community branch and the uncommitted sign-in work had never been merged; they now are. |
| | **Rebuilt the sign-in composition.** It is now one container: the carousel is flush with the container's edges, and the page doesn't scroll on desktop. |
| | **Moved the community into the Photographer Studio.** It is now in the Studio's own navigation. |
| | **Fixed one map bug.** |
| API acceptance suites | **712/712** across 8 suites: sign-in 68, community 116, console 324, e2e 53, branch 41, read-only 46, metadata 35, welcome 29 |
| Browser walk-throughs | platform 41/41 · Sign-in Page Manager 29/29 · existing authentication 18/18 · sign-in composition 33/33 |
| Migrations 020 + 021 | 42/42 checks in PGlite, on a fresh schema and on a copy of the 31 Oct production backup; 0 of 1,100 existing rows changed |
| Typecheck · production build | pass · pass |
| Not done | Messages; named collections; notices for featured *photographs*. Nib & Nosh's official logo and real installation records need real-world data. |

Part A below covers this pass. **Part B**, further down, is the original report of the community build (3 November), kept as it was written.

---

# Part A — Integration pass, 5 November 2026

## A1. Existing implementation audited

**What the repository actually held.** There were two lines of work, never combined:

| Line of work | Where it was | What it held |
|---|---|---|
| Community, discovery and spatial gallery | `feature/community-spaces`: 8 commits, `b849ac0` … `ae53bd7` | feed, discovery, public appreciation, Explore map, Nib & Nosh, locations, ARTINU in Spaces, installations, engagement, CEO analytics; migration 020 |
| Sign-in redesign and Sign-in Page Manager | **uncommitted** on `feature/auth-redesign`, which was branched from `main` and so had none of the community code | split-screen sign-in, full-page background, dynamic carousel, Console → Sign-in Page Manager; migration 021 |

**Why the community "wasn't visible".** The app that had been running locally was the `feature/auth-redesign` checkout, which has no community code at all. On the community branch itself, the Studio only had one **Community** link, and it sent photographers out of the Studio to the public `/community` shell. There were no Studio entries for Discover, Explore, Spaces, Activity or Settings.

**How the two were combined, without losing anything:**
1. The uncommitted work was saved first:
   - `git stash` entry **`stash@{0}`** ("auth redesign + sign-in page manager…"), still kept;
   - a patch copy in the session scratchpad.
2. The checkout moved to `feature/community-spaces`. Its 8 commits are untouched, with nothing reset or rewritten.
3. The stash was applied there. Seven files overlapped; all seven were resolved by hand, keeping both sides, and two of them needed no hand-editing.
4. The combined result is uncommitted on top of `ae53bd7`. `feature/auth-redesign` is unchanged (it equals `main`).

**What was broken.** The Console's location coverage map opened on a country-wide view instead of the locations. It was a React StrictMode double-mount bug, and it is fixed (see A8).

## A2. Authentication layout fixes — *implemented and tested*

The carousel used to sit inset in the white container with its own corners, so it read as a separate card. It now reads as one piece.

- **One container.** It owns the rounded corners (28 px on phones, 32 px from 1024 px up), the clipping and the shadow.
  - The carousel fills its half flush to the container's top, right and bottom edges, so the photograph's outer corners **are** the container's corners. Its straight edge meets the form.
  - There is no gap, no inner padding around the photograph, and no separate background.
- **Split.** 40 : 60 from 1280 px up, 46 : 54 at 1024 px, and 53 : 47 on a portrait tablet (form wider, so registration stays usable).
- **No page scroll on desktop.** From 768 px up, the container is exactly the viewport minus a margin of 40 / 32 / 24 px by breakpoint, or 20 px on laptop-height screens (≤ 820 px tall).
  - Sign-in and password recovery fit without any scrolling at 1920×1080, 1440×900, 1366×768, 1280×720, 1024×768 and 768×1024.
  - Long forms (registration) scroll **inside their own half**. The form is centred with `margin: auto`, so an overflowing form never loses its top.
- **Short screens.** On laptop-height screens the sign-in heading and gaps tighten. Spacing classes only; the form is unchanged.
- **Tablet.** The carousel's arrows and dots move to the top-right, so the caption keeps its full width.
- **Phone.** The photograph becomes a header flush with the top of the container, carrying the logo. The page scrolls normally, with no sideways scrolling.
- **Authentication logic: unchanged.** No form, handler, redirect or session code was touched.

Measured by `compose-check.mjs` at 7 sizes:
- page scroll is 0;
- the margin is equal on all four sides;
- the carousel is flush on 3 edges;
- the form fits;
- there is no horizontal overflow.

Result: 33/33 on `/signin`. On `/register/space` the long form scrolls inside its half, by design.

## A3. Full-screen background — *implemented and tested*

**Layers:**
1. A full-screen photograph.
2. A dark translucent overlay, plus a soft vignette.
3. One ivory container.
4. The form.
5. The carousel.

**Behaviour:**
- The background shows around all four sides of the container, and stays fixed while long forms scroll.
- The photograph is either the one the CEO chose in Console, or automatically a popular approved landscape photograph that the carousel isn't showing. It is never stock imagery, unless the API can't be reached; then the page's existing brand image stands in, silently.
- Blur and darkness come from the CEO's settings. Defaults: 6 px blur, 45 % overlay.
- A blurred image is fetched at half the screen width, since blur hides the detail.

## A4. Carousel integration — *implemented and tested*

**Slides:**
- One photograph at a time, fading by default (sliding if chosen), every 5 seconds by default.
- Each shows the real title, photographer, location and optional caption.

**Navigation:**
- arrows, dots with a progress pill, arrow keys, and swiping on phones;
- past 8 slides, a counter replaces the dots.

**Pausing:**
- It pauses on hover, while a keyboard user is inside it, and while the tab is hidden.
- It resumes from the time left, not from the start.

**Sources and fallback:**
- Only approved public photographs are used.
- With no active slides it shows gallery photographs; with nothing at all, the configured brand image. The layout never breaks.

**Loading:**
- The first image is fetched eagerly, only the next one is preloaded, and failed images are skipped rather than shown broken.

## A5. Sign-in Page Manager — *implemented and tested*

**Where:** Console → **Sign-in Page Manager**, inside the existing Console's Content group, not a separate app.

**Carousel:**
- **Adding:** browse and search the approved gallery, pick a photograph, and preview it as the carousel will show it. Title, description, photographer and location fill in automatically; adjust the display title or caption, set active, save.
- **List:** thumbnail, title, photographer, status, order, and last updated by whom. Actions: add, edit, remove (with confirmation), activate/deactivate, preview from a given slide, and **drag-and-drop reorder** (keyboard too).

**Sign-in Background** (a separate section):
- choose a photograph, or leave it automatic;
- overlay darkness and blur sliders, with a live mini-preview;
- save.

**Carousel timing:** interval 3–30 s, autoplay, pause on hover, fade or slide.

**Preview:** the real sign-in page full-screen, including unsaved changes, with its form disabled.

**Permissions** (enforced by the API, and mirrored in the nav):
- **CEO:** everything.
- **Manager:** the carousel, plus read-only background and timing.
- **IT, photographers, visitors:** refused.

Every change is audited.

## A6. Community navigation integration — *implemented and tested*

**The Studio rail** keeps its icon-only style and size, with tooltips and accessible names. It lists, in the requested order:
- Dashboard · Upload Work · My Gallery
- Uploaded Works · Recently Deleted — existing items, kept
- Community · Discover Photographers · Explore Map · ARTINU in Spaces · My Activity
- Installations · Insights — existing items, kept
- Notifications · Profile · Settings

**Community inside the Studio.** The same community pages are mounted at **`/studio/community/*`**, inside the Studio:
- a section strip on top: Feed · Discover photographers · Explore map · ARTINU in Spaces · Weekly themes · Collections · My activity;
- the feed at reading width, with the community sidebar beside it.

A base-path context keeps every in-app link (posts, themes, collections, activity) **inside the Studio**. Public visitors still use `/community` in its own shell. Share and canonical links stay public.

**Settings** (`/studio/settings`) opens the existing account page on its "Account & verification" pane. It isn't a duplicate page.

**Smaller fixes:**
- The rail now scrolls quietly when a window is too short for its 15 icons.
- The Studio's Insights page links into the Studio community.

Verified: every rail item opens the right page and highlights itself, posts open inside the Studio, and signed-out visitors are sent to sign in.

## A7. Photographer discovery — *implemented (3 Nov), retested*

Cards, profile photographs, specialisation, location, portfolio previews, follow/unfollow, search, category and location filters, and recommendation shelves, all on real photographer records. It is reachable from the Studio rail and the public community. **Tested this pass:** following a photographer from Discover in the Studio.

## A8. Explore Map — *implemented (3 Nov), retested; one bug fixed*

**The map:**
- ARTINU markers, photograph previews, photographer and location details, search, category filter, clustering, and navigation to photographs.
- Nib & Nosh uses the verified entry from migration 020: address, coordinates 12.99553, 77.55145, phone +91 99860 88681.
- Its marker is the **N&N monogram**, because no official logo exists in the project and none was invented.
- **Tested this pass:** the Nib & Nosh marker and its panel (address and phone) on the Studio map.

**Fixed: the Console coverage map ignored its locations.**
- *Symptom:* the map stayed on its opening view of India.
- *Cause:* under React's development double-mount, the replacement map inherited a "framed already" flag from the map that had just been removed.
- *Effect:* production builds don't double-mount, so live users were unlikely to see it.
- *Fix:* the flag now resets when a map is torn down. The map now frames the locations at zoom 12.

## A9. ARTINU in Spaces — *implemented (3 Nov), retested*

Photographs are shown in physical-looking frames with a placard: photograph, photographer, space, category, full address, city. Categories: cafés, restaurants, homes, offices, hotels, other spaces. It works publicly at `/in-spaces` and inside the Studio. **Tested this pass:** framed photographs with placards in the Studio, and the public page.

**Installation management** (Console → ARTINU in Spaces):
- Pick a location, browse the approved gallery, select photographs, preview them framed, add details, confirm and publish.
- Edit, move, change photograph, remove, and view history.
- It references the existing photograph; nothing is copied.
- **Tested this pass:** the CEO installed a photograph at Nib & Nosh through the wizard, and Nib & Nosh then showed it, credited.

## A10. CEO / Manager controls — *implemented and tested*

The Console nav is checked for each role, and the API enforces the same rules.

| Role | Sees | Doesn't see |
|---|---|---|
| CEO | Locations · ARTINU in Spaces · Community · Community insights · Sign-in Page Manager | — |
| Manager | Locations · ARTINU in Spaces · Community · Sign-in Page Manager | Community insights; location delete; sign-in background and timing (read-only) |
| IT | — | all of the above |
| Photographer | — | the Console itself (redirected) |

## A11. Database changes

All changes are additive. This pass added no further schema changes beyond 020 and 021.

| Migration | Adds |
|---|---|
| 020 (3 Nov) | `artworks.latitude/longitude` (nullable, both-or-neither); `artwork_appreciations`, `artwork_comments`, `locations`, `location_installations`, `community_themes`, `theme_submissions`, `profile_visits`; seeds Nib & Nosh and six draft themes; RLS on all seven |
| 021 (5 Nov) | `signin_slides` (references the artwork, one per photograph, deleted with it), `signin_page_settings` (one row; its background reference clears if that photograph is deleted); RLS on both |

**Production state.** A read-only catalog query on 5 November found none of 020's or 021's tables or columns in production.

## A12. Migrations created

- **`database/migrations/021_signin_page.sql`** (new): one transaction, safe to re-run, with a 7-row checklist at the end.
- **`020_community_spaces.sql`**: unchanged this pass.
- **Order:** 021 is independent of 020, so either can go first. The deployment order (Part B) still applies: **020 before the code**. The API tolerates 021 being absent: the sign-in page falls back to gallery photographs.

## A13. Tests executed

**API acceptance suites.** Each ran against its own fresh, isolated, in-memory API, with the production credentials blanked.

**Browser walk-throughs** (headless Chrome against that isolated API):
- **Platform (41 checks):** every Studio rail item; feed, appreciate, comment and follow inside the Studio; the Nib & Nosh marker and panel; Spaces; Activity; Settings; Upload Work and My Gallery still working; public anonymous appreciation; the Studio refusing signed-out visitors; the Console per role; the installation wizard; the coverage map's framing.
- **Sign-in Page Manager (29 checks):** add, reorder, deactivate, preview, remove; background; timing; manager read-only; background coverage and readability; auto-advance; buttons; hover pause and resume; phone swipe; long-form scroll.
- **Existing authentication (18 checks):** every role lands in the right place, `?next`, `?as`, wrong password, password visibility, Remember me, the phone tab, the registration menu, ArtPhile registration end to end, artist and space registration, forgot → reset → sign-in.
- **Sign-in composition:** measured at 7 screen sizes (see A2).

**Migrations.** 020 + 021 in PGlite (in-memory PostgreSQL 18), on a fresh schema and on a restore of the 31 October production backup.

**Not run:**
- **lint:** the repository has no linter configured;
- **unit tests:** there is no unit-test runner.

The acceptance suites are the project's integration tests, and the walk-throughs are its end-to-end tests.

## A14. Tests passed and failed

| Suite | Result |
|---|---|
| Sign-in page API | 68/68 |
| Community API | 116/116 |
| Console | 324/324 |
| End-to-end | 53/53 |
| Branch isolation | 41/41 |
| Read-only mode | 46/46 |
| Metadata | 35/35 |
| Welcome emails | 29/29 |
| Platform walk-through | 41/41 |
| Sign-in Page Manager walk-through | 29/29 |
| Authentication walk-through | 18/18 |
| Sign-in composition | 33/33 |
| Migrations 020 + 021 | 42/42 |
| Root typecheck | pass |

**Failures found and fixed this pass:**
1. The Console coverage map didn't frame its locations (StrictMode).
2. At 1280×720 and 1024×768 the sign-in form overflowed its half by 80 px and 32 px.
3. On a portrait tablet, the carousel arrows overlapped a squeezed caption.
4. Three walk-through scripts needed corrections. They weren't app faults.

**Known flaky test (existed before this work, reported, not fixed).** `scripts/e2e-check.mjs`'s `weekdayOffset()` picks a random local weekday but sends its UTC date. In India a Monday becomes a Sunday, and the server correctly refuses Sunday consultations. This fails roughly one run in three. It passed in this pass's run.

## A15. Production build status

**Pass.**
- Main entry chunk: 377.09 kB (`main`: 364.55 kB).
- The new pages load lazily: Sign-in Page Manager 53.9 kB, Studio community frame 3.6 kB.

## A16. Outstanding issues

**Before going live:**
- **Apply migration 020**, then deploy, with your authorisation. 021 can go in any time.

**Real-world data and assets:**
- **Map tiles:** production should use a tile provider (`VITE_MAP_TILE_URL` / `VITE_MAP_ATTRIBUTION`); OpenStreetMap's free tiles are for light use.
- **Nib & Nosh's official logo:** upload it in Console → Locations. Until then the N&N monogram is used.
- **Nib & Nosh's real installations:** record them in Console → ARTINU in Spaces. None were invented.

**Not built or partial:**
- **Not built:** Messages (shown as "Soon"), named collections, notices for featured *photographs* (no feature-a-photograph action exists).
- **Open in the public site, even from the Studio:** location detail pages and public photographer profiles. They are public pages by design.

**Existing issues, reported, not fixed:**
- The Remember me checkbox isn't wired to anything; sessions persist anyway.
- The e2e weekday test above.

**Leftovers and caveats:**
- **Stray folder:** delete `C:\c\` when convenient. My screenshot tool created it by mistake, and it holds only screenshots.
- **The production check's read-only guard didn't engage.** The read-only setting was passed through PGOPTIONS, which Supabase's pooler dropped. The query was still a catalog-only SELECT, which can't write. A second run inside an explicit read-only transaction was blocked by the permission system, so it wasn't repeated.

## A17. Features blocked by external credentials

Nothing is functionally blocked. Optional external items:

| Item | Status |
|---|---|
| Map tiles | a provider key for production is optional |
| Geocoding | Photon by default, with no key; `GOOGLE_PLACES_API_KEY` is optional, for better Indian coverage |
| Nib & Nosh logo | the file itself is needed |
| Cloudinary | the brief mentions it, but **the codebase doesn't use Cloudinary**: photographs live on Supabase Storage with resized variants. Every feature reuses each photograph's existing stored image; nothing is uploaded twice. |

## A18. Exact local testing instructions

From `D:\CODEDEV\ARTINU_V1_CLEAN\ARTINU_V1_CLEAN`, on branch `feature/community-spaces`:

```powershell
npm install
npm run dev:demo -- --fresh   # first run: rebuilds the throwaway local store with the new tables' demo data
```

Then open **http://localhost:5173**. The data is in-memory demo data, never production. After the first run, `npm run dev:demo` is enough.

| Where | Sign in as |
|---|---|
| `/signin`, `/register/artist`, `/forgot-password` | anyone, or nobody |
| `/studio` → the rail's Community, Discover, Explore Map, ARTINU in Spaces, My Activity, Settings | `photographer.demo@artinu.in` / `ARTINU@Photo2026` |
| `/console/content/sign-in-page`, `/console/locations`, `/console/installations`, `/console/community`, `/console/community/insights` | `ceo@artinu.in` / `ARTINU@CEO2026` (or `manager@artinu.in` / `ARTINU@Mgr2026`) |
| `/community`, `/community/explore`, `/in-spaces` | nobody (public) |

**Checks:**
- `npm run typecheck`
- `npm run build --workspace client`
- **API suites:** start an isolated API in **Git Bash** and point each suite script at its port; see the header of `scripts/signin-page-check.mjs`. Git Bash is needed because PowerShell's `$env:X=''` deletes a variable.

## Status at a glance

| Status | What |
|---|---|
| **Implemented and tested** | sign-in composition, background, carousel, Sign-in Page Manager, Studio navigation and the community inside the Studio, discovery, public appreciation, comments, the Explore map with Nib & Nosh, ARTINU in Spaces, installation management, role-based Console navigation, migrations 020 + 021 (locally) |
| **Implemented but not tested this pass** | the community's themes, collections, insights and moderation screens, and engagement notifications: tested on 3 Nov (Part B), not re-walked here |
| **Partially implemented** | Messages (placeholder), Collections (the existing Save, not named collections), featured-photograph notices (photographers only) |
| **Blocked** | nothing by credentials; production deployment and migrations await your authorisation |

## Git state

| | |
|---|---|
| `feature/community-spaces` | 8 commits up to `ae53bd7`, unchanged; this pass is uncommitted on top |
| `stash@{0}` | backup of the sign-in work as it was on `feature/auth-redesign` |
| `feature/auth-redesign` | equals `main`; its work now lives on the community branch |
| `main` | `c313732`, untouched |
| Pushed, merged or deployed | nothing |

---

# Part B — The community build, 3 November 2026 (original report)

**Date:** 3 November 2026 · the eight commits b849ac0 … ae53bd7.

## At a glance

| | |
|---|---|
| Scope | All ten priorities, built end to end: database, API, UI |
| Code | 39 files created, 29 existing files modified; about 9,200 lines of code added, 12 existing lines changed |
| Acceptance suites | 644/644 checks across 7 suites, including 116 new community checks |
| Migration 020 | 24/24 checks on a fresh schema and on a copy of production |
| Browser walk-throughs | 17/17 checks; they found 3 defects, all fixed |
| Typecheck, production build | pass, pass |
| Failing tests | none |
| Not built or partial | Messages; named collections; notices for featured *photographs*; Nib & Nosh's logo and installation records still need real data |

The phase-by-phase log is in [docs/community/DEVELOPMENT_LOG.md](docs/community/DEVELOPMENT_LOG.md).

---

## 1. What was implemented

Listed in the spec's priority order. Everything runs on real data: no
photographer, count or installation is invented.

### 1 · Community feed — `/community`

- **Layout.** Three columns on desktop: side navigation, feed, sidebar. On phones
  it collapses to one column with a top bar and a bottom navigation bar. It uses
  the existing tokens, type and logo.
- **Side navigation.** Profile card, Home, Discover Photographers, Explore Map,
  ARTINU in Spaces, Weekly Themes, Messages (marked "Soon"), Collections, My
  Portfolio (photographers only), My Activity, Settings (per role).
- **Feed tabs, all infinite-scrolling:**
  - **For You** ranks by recency, appreciations, views, featured status, the
    photographers you follow, and the categories you appreciate or save, and
    spreads photographers out so one doesn't fill the page.
  - **Following**, **Latest** and **Featured**.
  - **Nearby** uses the browser's location (asked only on that tab).
- **Posts.** Each shows:
  - a large image (aspect kept, letterboxed only when extreme), the
    photographer's avatar, name and profile link, location, category and
    caption;
  - **APPRECIATE** with a live count, inline comments, view count, Save, Share
    and Follow.
- **The APPRECIATE mark.** It's ARTINU's own, not a heart: a viewfinder's four
  corners around a point of light, with a small spark burst.
- **Post page.** `/community/p/:id` counts a view.
- **Sidebar.** Featured-photographer spotlight, weekly themes, trending
  categories, featured photographs, featured photographers, new artists,
  recommended photographers and announcements. Announcements are the ones
  Console already sends, shown to signed-in members of their audience.

### 2 · Photographer discovery — `/community/discover`

- **Shelves.** Around Bengaluru, New photographers (joined in the last 60 days),
  Architecture, Nature, Street, Travel, Featured ARTINU artists.
- **Finding people.** Search, plus category and location filters.
- **Cards** show avatar, specialisation (their most-used category), city,
  portfolio preview, photograph count, followers and appreciations, with
  Follow/Unfollow (the existing `follows`) and View portfolio.
- **Who appears.** Only real photographers with approved work.

### 3 · Public appreciation, no sign-in needed

Anyone can appreciate an approved photograph: in the feed, on post pages, in
map previews, and on the gallery's own photograph page.

- **Signed out.** The browser keeps a random visitor id. The server stores only
  HMACs of it and of the IP.
- **Signed in.** The appreciation belongs to the account. One the same browser
  made before signing in is taken over, not counted twice.
- **Limits.** One per account and one per browser per photograph, enforced by
  unique indexes. On top of that, per-network daily caps and per-minute burst
  limits.
- **Counts.** Derived from the stored rows, never a client-side counter. They
  are pushed live to every open page over the existing server-sent-events
  channel.
- **Privacy.** Private and unapproved photographs return 404.

### 4 · Explore Through Frames — `/community/explore`

- **Map.** Leaflet 1.9.4 with OpenStreetMap tiles.
- **Markers** are ARTINU-styled: photograph-thumbnail pins, number clusters, and
  place badges showing a logo or a monogram.
- **Exploring.** City and place search, a category filter, and clustering that
  re-forms as you zoom.
- **Previews.** A photograph preview has APPRECIATE and a link to the
  photographer. A place opens a panel with its branding, name, full address,
  cover, on-site photographs, installed photographs, photographers, contact
  details and "Explore the artwork".

### 5 · Nib & Nosh Cafe

- **Seeding.** Migration 020 seeds it with the verified name, address,
  coordinates (12.99553, 77.55145), phone, website and Google Maps link.
- **Links.** It's tied to its existing homepage collaboration card and its space
  record, matched by name.
- **Images.** The cover comes from that card. The eight on-site photographs (six
  installed frames and two interiors) are images already in the project.
- **Logo.** The project has no official logo, and none was invented. The marker
  is an elegant "N&N" monogram until a logo is uploaded in Console → Locations.
- **Installations.** None were invented. It shows installations once staff
  record the real ones.

### 6 · CEO / Manager location management — Console → Locations

- **Locations.** Cafés, restaurants, offices, homes, hotels and other spaces, with:
  - name, category, address, city, state, PIN, country;
  - latitude and longitude, set with an address lookup and an interactive
    click-or-drag map picker;
  - logo, cover and up to 12 on-site photographs (uploaded);
  - description, phone, email, website, Maps link, and active/inactive status;
  - a coverage map of every location.
- **CEO.** Everything, including deleting. A delete is refused when the
  location has installation history; it should be made inactive instead.
- **Manager.** Adds and edits locations, assigns photographs and manages
  installations. Without `branches.view_all`, they see only their branch's
  locations. They cannot delete locations or see community insights.
- **Enforcement.** All of this is enforced by the API (`requireModule` +
  `requirePermission` + branch scope), not just hidden in the UI.

### 7 · ARTINU in Spaces — `/in-spaces`, `/in-spaces/:slug`, `/community/spaces`

- **Framing.** Every active installation is shown as a framed print, with a
  moulding chosen from the recorded frame style, a mat, glass sheen and depth.
- **Placard** below each frame: title, photographer, space, category, full
  address, city.
- **Layouts.** Individual frames, grid, by space, by city.
- **Filters.** By category.
- **Location pages.** Each location has its own page.

### 8 · Installation assignment — Console → ARTINU in Spaces

- **The wizard has five steps:**
  1. Location.
  2. Photographs: browse the existing gallery and multi-select.
  3. Preview each one framed, choosing the frame style.
  4. Details: placement, date, notes, draft or active.
  5. Confirm the physical location, then publish.
- **After publishing.** Staff can edit, move to another location, change the
  photograph, mark active or removed, and view history (from the audit log).
  Drafts can be deleted.
- **No copies.** An installation references the existing photograph row and its
  stored image; nothing is copied. A photograph can hang in many spaces and a
  space can hold many photographs. The same photograph can't be listed twice as
  current in one space.

### 9 · Photographer engagement

- **Weekly themes.**
  - Public list and detail pages.
  - A photographer can enter up to three of their own approved photographs per
    active theme, and withdraw them.
  - Console creates, edits, publishes and archives themes. Publishing notifies
    photographers.
  - The six suggested themes are seeded as **drafts**.
- **Featured photographer.** The sidebar spotlight rotates weekly through the
  curated featured list. It shows the profile, introduction (the curator's note
  or the bio), specialisation, selected photographs and a portfolio link.
- **Notifications** (six new types, with icons on the existing Notifications
  page):
  - appreciations: by name for accounts, milestones (1, 5, 10, 25…) for
    anonymous visitors;
  - comments and new followers;
  - being added to the featured photographers;
  - a photograph being installed;
  - a theme being published.
- **Studio → Insights.** Real numbers only: views, appreciations, comments,
  followers, profile visits (counted once per visitor per day, never your own),
  installations, a weekly trend, top photographs and recent activity.

### 10 · CEO analytics — Console → Community insights

- **Totals:**
  - photographers, active photographers, new registrations and weekly-active
    photographers;
  - photographs uploaded and approved;
  - appreciations, comments and follows;
  - installations, partner locations and cities.
- **Trends.** Registrations, uploads and appreciations over the chosen range
  (7, 30, 90 or 365 days).
- **Rankings and breakdowns.** Most-appreciated photographs, most-active
  photographers, coverage by city and category mix.
- **Privacy.** No email addresses or phone numbers are shown.

### Also, connecting it to what already existed

- **Gallery photograph page.** It has APPRECIATE, signed out too.
- **Artist profiles.** They record visits for the photographer's Insights.
- **Studio's edit dialog.** It can pin, move or remove a photograph on the map.
  Leaflet loads only when that control is opened.
- **Editing a photograph's location.** The server looks the new place up and
  moves the pin there, unless the photographer pins it themselves in the same
  edit. If the place can't be found, the old pin is cleared rather than left
  pointing somewhere wrong.
- **`npm run backfill:coordinates --workspace server`.** Pins existing
  photographs from the place they already name. It is a dry run unless given
  `--execute`.
- **Console navigation.** A new "Spaces & community" group, filtered by
  permission.
- **Public navigation.** Gains Community.

### API (40 endpoints)

| Mounted at | Endpoints |
|---|---|
| `/api/community` (public; sign-in optional) | `GET /feed` · `GET /posts/:artworkId` · `GET POST DELETE /posts/:artworkId/appreciation` · `GET POST /posts/:artworkId/comments` · `DELETE /comments/:commentId` · `GET /photographers` · `GET /photographers/groups` · `POST /photographers/:artistId/visit` · `GET /sidebar` · `GET /map` · `GET /places` · `GET /locations/:slug` · `GET /in-spaces` · `GET /themes` · `GET /themes/:slug` · `POST /themes/:themeId/entries` · `DELETE /themes/:themeId/entries/:artworkId` · `GET /me/activity` · `GET /me/insights` |
| `/api/admin/locations` | `GET /` · `GET /installable` · `GET /:id` · `POST /` · `PATCH /:id` · `DELETE /:id` |
| `/api/admin/installations` | `GET /` · `POST /` · `PATCH /:id` · `DELETE /:id` · `GET /:id/history` |
| `/api/admin/community` | `GET POST /themes` · `PATCH DELETE /themes/:id` · `GET /comments` · `PATCH /comments/:id` · `GET /insights` |

---

## 2. Files created (39)

| Area | Files |
|---|---|
| Shared | `shared/src/community.ts`: constants, types and validation schemas |
| Database | `database/migrations/020_community_spaces.sql` |
| Server: routes | `server/src/routes/community.routes.ts`, `server/src/routes/community-admin.routes.ts` |
| Server: services | `community.service.ts`, `community-discovery.service.ts`, `community-themes.service.ts`, `community-insights.service.ts`, `location.service.ts` (all in `server/src/services/`) |
| Server: script | `server/src/scripts/backfill-artwork-coordinates.ts` |
| Tests | `scripts/community-check.mjs` |
| Client: community | `client/src/features/community/CommunityLayout.tsx`, `monogram.ts`; `components/` `cards.tsx`, `engagement.tsx`, `GalleryFrame.tsx`, `InSpacesGallery.tsx`, `MapView.tsx`, `MapPicker.tsx`; `pages/` `CommunityFeedPage.tsx`, `CommunityPostPage.tsx`, `DiscoverPage.tsx`, `ExploreMapPage.tsx`, `CommunitySpacesPage.tsx`, `ThemesPage.tsx`, `ThemeDetailPage.tsx`, `SavedPage.tsx`, `ActivityPage.tsx` |
| Client: public | `client/src/features/public/pages/ArtinuInSpacesPage.tsx`, `SpaceLocationPage.tsx` |
| Client: Console | `client/src/features/console/pages/ConsoleLocationsPage.tsx`, `ConsoleInstallationsPage.tsx`, `ConsoleCommunityPage.tsx`, `ConsoleCommunityInsightsPage.tsx` |
| Client: Studio | `client/src/features/artist/pages/ArtistInsightsPage.tsx` |
| Client: plumbing | `client/src/services/community.service.ts`, `client/src/lib/visitor.ts` |
| Docs | `docs/community/DEVELOPMENT_LOG.md`, `DEVELOPMENT_REPORT.md` (this file) |

## 3. Existing files modified (29)

Every change to existing files adds to them. Only 12 existing lines changed in
total, and no existing behaviour was removed.

| File | Change |
|---|---|
| `shared/src/index.ts` | exports `community.ts` |
| `shared/src/constants.ts` | six notification types; `locations` and `community` Console modules for CEO and Manager |
| `shared/src/permissions.ts` | six permissions: `locations.manage`, `locations.delete`, `installations.manage`, `community.manage`, `community.moderate`, `community.insights` |
| `shared/src/types.ts` | `Artwork.latitude` / `longitude` |
| `shared/src/schemas.ts` | the artwork edit accepts latitude and longitude, sent together |
| `server/src/database/table.ts` | the in-memory driver enforces unique indexes (`UniqueRule`) as Postgres does |
| `server/src/database/db.ts` | seven tables, their record types and memory unique rules |
| `server/src/database/seed.ts` | demo coordinates, Nib & Nosh, two demo locations with demo installations, themes |
| `server/src/routes/index.ts` | mounts the four new routers |
| `server/src/routes/artwork.routes.ts` | an edit geocodes a changed location when no pin is sent |
| `server/src/routes/user.routes.ts` | a new-follower notification |
| `server/src/routes/upload.routes.ts`, `server/src/services/storage.service.ts` | a `locations` upload folder |
| `server/src/services/featured-artists.service.ts` | notifies newly featured photographers |
| `server/src/services/geocode.service.ts` | `searchPlaces()` for map search and address lookup |
| `server/package.json` | the `backfill:coordinates` script |
| `client/package.json`, `package-lock.json` | `leaflet` 1.9.4 and `@types/leaflet` 1.9.12, pinned exactly (npm also re-sorted two existing qrcode lines) |
| `client/src/routes/router.tsx` | community, public, Studio and Console routes |
| `client/src/components/layout/PublicNav.tsx` | Community link |
| `client/src/features/console/ConsoleLayout.tsx` | "Spaces & community" group; items can require a permission |
| `client/src/features/artist/ArtistLayout.tsx` | Insights and Community links |
| `client/src/features/artist/pages/ArtistPortfolioPage.tsx` | the map-pin control in the edit dialog |
| `client/src/features/public/pages/ArtworkDetailPage.tsx` | APPRECIATE button |
| `client/src/features/public/pages/ArtistProfilePage.tsx` | records a profile visit |
| `client/src/features/shared/pages/NotificationsPage.tsx` | icons for the six new types |
| `client/src/hooks/useContentSSE.ts` | passes live appreciation and comment counts to the page |
| `client/src/styles/globals.css` | map and marker styles |
| `.env.example` | documents `VITE_MAP_TILE_URL` and `VITE_MAP_ATTRIBUTION` |

## 4. Database changes

All additive. No existing row is rewritten or deleted, and no existing column
changes type or nullability.

| Object | Purpose | Integrity |
|---|---|---|
| `artworks.latitude`, `artworks.longitude` | where a photograph was taken | nullable; CHECK both-or-neither and in range; partial index on approved, pinned rows |
| `artwork_appreciations` | APPRECIATE by an account or a browser | FKs to artworks and users (cascade); CHECK account or visitor; **unique (artwork, user)** and **unique (artwork, visitor_hash)**; indexes for counts and network caps |
| `artwork_comments` | comments (accounts only) and moderation | FKs; body 1–1000 characters; status visible/hidden; indexes by photograph and by author |
| `locations` | physical ARTINU spaces | unique slug; category, status, latitude and longitude CHECKs; optional FKs to `spaces` and `cafes`; branch |
| `location_installations` | which existing photograph hangs where | FK to locations **RESTRICT** (no orphaned history), FK to artworks cascade, optional FK to orders; state draft/active/removed; date CHECK; **unique current (location, artwork)** |
| `community_themes` | weekly themes | unique slug; status and date CHECKs |
| `theme_submissions` | theme entries | FKs; **unique (theme, artwork)** |
| `profile_visits` | profile visits for Insights | **unique (artist, visitor, day)**, so it counts people, not reloads |

Row-level security is enabled on all seven new tables with no policies, the
rule every other table follows. The anon key can read nothing; the API uses the
service-role key and does its own authorisation.

Reused rather than duplicated:

- `follows` for following;
- `wishlists` for Save / Collections;
- `notifications` for every notice;
- `audit_logs` for installation history;
- `cafes` and `spaces` for Nib & Nosh's links;
- the existing featured-artists list for the spotlight.

## 5. Migrations created

**`database/migrations/020_community_spaces.sql`.** It runs after 016–019, in
one transaction (`begin … commit`), and is safe to re-run (`if not exists`
throughout, seeds guarded).

- **What it seeds.** Nib & Nosh with the verified details, and six example themes
  as drafts. Nothing is published or claimed to be installed.
- **Checks.** It ends with a 15-row checklist query.
- **Status.** Validated in PGlite only; **not applied to production.**

---

## 6. Tests executed

| Test | What it covers | How |
|---|---|---|
| `npm run typecheck` | shared, server, client and edge middleware | tsc |
| `npm run build --workspace client` | production build | Vite |
| `scripts/community-check.mjs` (**new**, 116 checks) | see list below | isolated in-memory API |
| Existing suites: console, e2e, read-only, branch, metadata, welcome | regressions across the rest of the app | each on its own fresh isolated API |
| Migration 020 validation (24 checks) | DDL, constraints, uniqueness, FK behaviour, seeds, idempotence; run on a fresh schema and on a restored copy of the 31 Oct production backup with 016–019 applied | PGlite (PostgreSQL 18), outside the repo |
| Browser walk-throughs (17 checks) | the installation wizard end to end; signed-out APPRECIATE on the gallery page surviving a reload; state kept when navigating back; the Studio map pin saved through the API | Chrome via puppeteer-core, outside the repo |
| Responsive screenshots | community, map, ARTINU in Spaces, Console and Studio pages | Chrome at 1440 px and 390 px |

The community suite covers:

- the feed tabs and paging;
- anonymous and signed-in appreciation: duplicates, caps, burst limit, and the
  takeover on sign-in;
- comments and moderation;
- discovery, map and place search;
- locations and installations: **permissions**, branch scope, safe delete;
- themes, insights, and that private data never leaks.

The repository has no linter or unit-test runner, and none was added (the spec
also asks for no unnecessary dependencies). The PGlite and browser tools ran
outside the repository for the same reason.

## 7. Tests passed

| | Result |
|---|---|
| Typecheck | pass |
| Production build | pass |
| Community | 116/116 |
| Console | 324/324 |
| e2e | 53/53 |
| Read-only | 46/46 |
| Branch | 41/41 |
| Metadata | 35/35 |
| Welcome | 29/29 |
| Migration 020: fresh schema / production copy | 24/24 / 24/24. On the copy, the migration's own checklist was 15/15 and none of the 1,082 existing rows in 32 tables changed. |
| Browser walk-throughs | 17/17 |
| Screenshots | no horizontal overflow at 390 px, no errors |

**Total: 644/644 acceptance checks.**

## 8. Tests failed

**None outstanding.** These failures were found during the work and fixed:

1. **Every APPRECIATE click failed in the browser.** The client posted a JSON
   `null` body, which the API's strict JSON parser rejects with a 400. The API
   suite calls the server directly and couldn't see it; the browser walk-through
   did. Fixed in `cd150a9`.
2. **Going back to the feed or a gallery page could show the state from before
   an appreciation.** That happened within the one-minute cache window. Fixed in
   `cd150a9`. A negative control (the fix switched off) fails the same check,
   so the test is real.
3. **Migration 020's coordinates CHECK accepted a latitude without a
   longitude.** NULL in `BETWEEN` is unknown, and a CHECK passes on unknown.
   Fixed in `563cdc7`.
4. **A moved map pin read as "Save 2 changes".** Fixed in `930f7c6`.
5. Test-side only: five checks expected 400 where the API correctly returns 422
   for validation errors, the project's convention.

## 9. Build status

- `npm run typecheck`: **pass**.
- `npm run build --workspace client`: **pass**. The entry chunk is 374,914 bytes
  (105 kB gzipped), against 364,551 on `main`. Most of the +10 kB is shared
  validation schemas pulled into the entry (see Recommendations).
- Leaflet and all the new pages load lazily.

---

## 10. Features completed

**Community**
- [x] Three-column layout, the side-navigation items, and responsive phone navigation
- [x] Feed tabs For You, Following, Latest, Featured and Nearby, with every post feature in the spec
- [x] A distinct APPRECIATE interaction, with animations and transitions
- [x] Every right-sidebar section

**Discovery and appreciation**
- [x] Discovery: profiles, previews, counts, follow, search, filters, all seven groups, real data only
- [x] Public appreciation without sign-in: duplicate protection, server validation, rate limits, spam controls, live counts, account association, no private access

**Map and locations**
- [x] Explore Through Frames: thumbnails, names, previews with APPRECIATE, profile links, search, category filter, clustering, custom markers
- [x] Nib & Nosh with the verified details, linked to installation management, and a branded fallback marker
- [x] Location management with a map selector, CEO and Manager rights, and backend enforcement

**ARTINU in Spaces**
- [x] Framed gallery with placards, categories and four layouts
- [x] Installation workflow, every management action, history; references, never copies

**Engagement and analytics**
- [x] Weekly themes with entries, the rotating featured photographer, and the photographer dashboard
- [x] Notifications for appreciations, comments, followers, featured photographers, installations and themes
- [x] CEO analytics: every metric in the spec, charts and a range filter

**Database**
- [x] Foreign keys, indexes, RLS, server-side permissions, pagination, a transactional migration, and no duplicated photographer or artwork records

## 11. Features partially completed

| Feature | State | Why |
|---|---|---|
| **Messages** | not built; shown as "Soon" in the navigation | the spec gives no requirements beyond the navigation entry, and direct messaging needs its own design (privacy, moderation, blocking). It wasn't faked. |
| **Collections** | the existing saved photographs (Save); named collections aren't built | Save works end to end; multiple named collections would need a new table and UI |
| **Notices for featured *photographs*** | sent when a photographer is featured, not a single photograph | no staff action features an individual photograph today (`artworks.featured` is only set by seed and import). Adding one is a product decision, because that flag also marks the artist as featured on the artists page. |
| **Nib & Nosh logo** | monogram marker | no official logo in the project; upload it in Console → Locations |
| **Nib & Nosh installations** | none shown | there are no verified records to reuse, and the spec forbids inventing them; staff record them in Console → ARTINU in Spaces |
| **Map photographs in production** | will be empty at launch | existing photographs have no coordinates until the backfill runs (authorised separately) or photographers pin them |
| **Themes in production** | Themes page empty at launch | the six themes are seeded as drafts; publish one in Console → Community |
| **Transactions in the app** | multi-row actions run row by row | the data layer (PostgREST) has no transactions. Unique indexes keep every row valid, and a bulk installation reports which photographs were skipped. |

## 12. Outstanding external API requirements

| Service | Needed for | What to do |
|---|---|---|
| **Map tiles** | Explore map, Console pickers | Works now with OpenStreetMap's public tiles, but their usage policy rules out heavy production traffic. For production, set `VITE_MAP_TILE_URL` and `VITE_MAP_ATTRIBUTION` on Vercel to a provider (MapTiler, Stadia, Carto, Mapbox) with a key, then rebuild. |
| **Geocoding** | address lookup, map search, auto-pinning, backfill | `GEOCODE_PROVIDER=photon` (the default) needs no key: fair use, about one request a second. For better coverage of Indian localities, set `GEOCODE_PROVIDER=google` and `GOOGLE_PLACES_API_KEY` (billing enabled). `none` turns it off. |
| **Nib & Nosh logo** | its marker and page | the official file, uploaded in Console |

No other new credentials are needed. Uploads use the existing storage driver,
and notifications use the existing in-app inbox.

## 13. Security considerations

- **Anonymous identity.**
  - The visitor id is random, kept in the browser, and sent as `x-artinu-visitor`.
  - The server validates it as a UUID and stores only `HMAC-SHA256(JWT_SECRET, …)`
    of it and of the IP, never the raw values.
  - Rotating `JWT_SECRET` breaks the link to existing anonymous rows, so each
    browser could appreciate a photograph once more.
- **Duplicates** are impossible at the database level: unique partial indexes
  on (artwork, user) and (artwork, visitor), mirrored by the in-memory driver.
- **Abuse limits** apply in every environment:

  | Limit | Allowance |
  |---|---|
  | per identity | 30 appreciations a minute |
  | per network | 120 appreciations a minute |
  | anonymous, per photograph per network | 10 a day |
  | anonymous, per network | 300 a day |
  | comments, per account | 5 a minute, plus a 409 for the same text repeated within 10 minutes |

  The daily caps count stored rows. The per-minute windows are in memory, so
  they are per server instance.
- **Honest limit.** Someone with many networks can still inflate anonymous
  counts. The caps bound the rate; they can't prove a person.
- **Shared networks.** People behind one public IP share the network caps:
  offices, and mobile carriers using carrier-grade NAT. At ARTINU's current
  traffic that's unlikely to bind, and the refusal asks them to sign in, which
  lifts it.
- **Client IPs.** The caps need the real client IP. That holds today: the
  browser calls Render directly (`vercel.json` has no API rewrite), and
  `trust proxy` is 1. **If a CDN or proxy is ever put in front of the API,
  revisit `trust proxy`**, or every visitor shares one network's caps.
- **Comments.** Signing in is required to post. They render as text (no HTML),
  are limited to 1–1000 characters, and are moderated with an audit trail.
  Hidden comments aren't served publicly.
- **Private data.**
  - Public endpoints serve approved photographs only (anything else is 404)
    and public profile fields only (no email or phone).
  - Inactive locations are hidden from the public.
  - Community responses are sent `Cache-Control: private, no-store`.
  - Live events carry only a photograph id and a count.
- **Authorisation** is enforced server-side for every admin action: module +
  permission + branch scope.
  - Deleting a location is CEO-only and refused when it has history.
  - Only draft installations can be deleted.
  - Theme entries must be the photographer's own approved work, at most three
    per theme.
- **Database.** RLS is on for every new table and the anon key reads nothing.
- **Markup and links.** Map-marker HTML is escaped. Web addresses are
  validated, and uploads use the existing upload checks.
- **Production safety during this work.**
  - Every server started used the in-memory driver with the Supabase variables
    blanked, and no command wrote to production.
  - Migration 020 was tested only in PGlite.
  - The backfill script is a dry run by default, and it is also blocked by
    `READ_ONLY_MODE`.
  - The root `.env` and every environment variable are untouched; only the
    `.env.example` template gained two documented lines.

## 14. Exact commands to run the application

These run safely, on throwaway local data, from PowerShell or Git Bash.

```powershell
cd D:\CODEDEV\ARTINU_V1_CLEAN\ARTINU_V1_CLEAN
git switch feature/community-spaces
npm install
npm run dev:demo -- --fresh
```

Open <http://localhost:5173>. The script prints the demo accounts, for example
`ceo@artinu.in` / `ARTINU@CEO2026`, `manager@artinu.in` / `ARTINU@Mgr2026` and
`photographer.demo@artinu.in` / `ARTINU@Photo2026`.

**`--fresh` is needed the first time on this branch.** It discards the
throwaway local store (`server/.data/db.json`, last written 7 Oct). That store
predates the new tables, and the community seed (locations, themes, map pins)
is only written into an empty store. After that, `npm run dev:demo` is enough.
`dev:demo` forces the in-memory database, local uploads and console mail
whatever `.env` says.

Where to look:

| Page | Sign in as |
|---|---|
| `/community` (feed), `/community/explore` (map), `/community/discover`, `/community/themes` | anyone, or nobody |
| `/in-spaces` (ARTINU in Spaces) | nobody |
| `/console/locations`, `/console/installations`, `/console/community`, `/console/community/insights` | CEO or Manager (insights: CEO) |
| `/studio/insights`, and Studio → Portfolio → ⋯ → Edit details → "Pin on the map" (or "Move the pin") | the demo photographer |

Checks:

```powershell
npm run typecheck
npm run build --workspace client
```

To run the community suite, start an isolated API in **Git Bash** and run the
suite from a second terminal. Git Bash is needed because in PowerShell
`$env:X = ''` *deletes* a variable, which would let the production values in
`.env` back in.

```bash
# Git Bash, terminal 1 — an isolated, in-memory API
cd /d/CODEDEV/ARTINU_V1_CLEAN/ARTINU_V1_CLEAN/server
DATA_DRIVER=memory MEMORY_PERSIST=false SEED_DEMO_DATA=true STORAGE_DRIVER=local \
  SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= SUPABASE_ANON_KEY= SUPABASE_DB_URL= \
  READ_ONLY_MODE=false GEOCODE_PROVIDER=none MAIL_PROVIDER=console PAYMENT_PROVIDER=mock_qr \
  PORT=4310 npx tsx src/index.ts

# terminal 2, from the repository root
node scripts/community-check.mjs 4310
```

- **Safety.** The suite refuses to run against anything but an in-memory API.
- **Re-runs.** Use a fresh API each time: the anonymous network caps are daily.
- **Other suites.** Same pattern: `console-check.mjs`, `e2e-check.mjs`,
  `branch-check.mjs`, `metadata-check.mjs`, `readonly-check.mjs` (with
  `READ_ONLY_MODE=true`), `welcome-email-check.mjs --port <port>`.

## 15. Was anything pushed or deployed?

**No.**

- Nothing was pushed to GitHub, merged, or deployed to Vercel or Render.
- No production data or schema was changed. Migration testing used a local
  PGlite restore of the 31 October backup.
- **Migration 020 has not been applied to production.**
- No environment variable was changed.
- The work exists only as eight local commits on `feature/community-spaces`:

| Commit | |
|---|---|
| `b849ac0` | Community, Explore map and ARTINU in Spaces: schema and API |
| `a6aeeab` | Community acceptance suite: 116 checks |
| `f6f6e3f` | Community UI: feed, discovery, Explore Through Frames, ARTINU in Spaces |
| `ad84e3d` | Console and Studio: locations, installations, community, insights |
| `563cdc7` | Migration 020: coordinates are both-or-neither, enforced |
| `cd150a9` | Gallery Appreciate, profile visits, Studio map pin, coordinate backfill (and the two APPRECIATE fixes) |
| `930f7c6` | Studio: a moved map pin counts as one change |
| *(this commit)* | Development report and log |

`docs/audits/` was untracked before this work and is left as it was.

---

## Deploying (only with your authorisation)

The order matters. The new endpoints read the seven new tables, and an artwork
edit now writes latitude and longitude. Code deployed before the migration
would fail on those requests.

1. **Back up production** (as on 31 October).
2. **Apply migration 020:**
   `psql -X -v ON_ERROR_STOP=1 -f database/migrations/020_community_spaces.sql`,
   or paste it into the Supabase SQL Editor. Then run the checklist at the
   end of the file: 15 rows, all true.
3. **Merge `feature/community-spaces` into `main` and push.** Render and
   Vercel deploy automatically. Before that, optionally set
   `VITE_MAP_TILE_URL` / `VITE_MAP_ATTRIBUTION` on Vercel (see §12).
4. **Optional backfill, separately authorised.** It pins existing photographs on
   the map; without it, the map's photograph layer starts empty.
   - `npm run backfill:coordinates --workspace server` is a dry run that prints
     the plan.
   - `npm run backfill:coordinates --workspace server -- --execute` writes it,
     with `READ_ONLY_MODE=false` for that one run.
5. **In Console:**
   - upload Nib & Nosh's logo;
   - record its real installations;
   - publish a weekly theme.

## Recommendations

- **Trim the entry chunk by about 10 kB.** Mark `shared` as side-effect free
  (`"sideEffects": false` in `shared/package.json`) so the bundler can drop
  validation schemas the entry doesn't use. That needs its own build and suite
  run, so it wasn't done here.
- **A pre-existing bug, reported rather than fixed.** When two photographers'
  names produce the same slug, the profile lookup (`slugIndex()` in
  `server/src/services/user.service.ts`) gives the second one `name-xxxx`. But
  every public link, including the community's, uses the bare slug, so the
  second photographer's links open the first one's profile. It only affects
  clashing names.
- **Abuse monitoring.** The anonymous caps are deliberately generous. After
  launch, watch Console → Community insights for spikes and tune
  `ENGAGEMENT_LIMITS` in `server/src/services/community.service.ts`.
- **When volume grows.** The daily network cap reads that network's anonymous
  appreciations and applies the 24-hour cut in the API, because the data
  layer's `find` filters on equality only. That's fine now. At scale, add a
  time-range condition to `Table.find` and push the cut into the query.
