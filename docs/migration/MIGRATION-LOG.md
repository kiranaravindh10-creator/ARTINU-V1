# Next.js migration log

Branch `migration/nextjs`, worktree `ARTINU_V1_NEXTJS`, started from `9401312` (Release 2, on
top of Release 1 `0f7908c`). The original stays untouched in the `ARTINU_V1_CLEAN` working copy
(`feature/community-spaces`) and is the reference for every comparison.

Approach (agreed 2026-12-09): staged, with a full regression check after each stage. Protected
areas stay client-rendered, because the session token lives in browser storage and authentication
is not changing.

## Regression method

The harness lives outside both repos, in `D:\CODEDEV\ARTINU_V1_CLEAN\_migration-harness`.

- `pages.mjs` turns the route inventory into 107 concrete pages, each with the role it is viewed as.
- `capture.mjs` captures every page at 320, 360, 375, 390, 768, 1024, 1440 and 1920px, each in a fresh signed-in context:
  - every visible element's box, its computed style and its text;
  - SEO tags;
  - document size and sideways overflow;
  - console errors, page errors and failed requests;
  - a full-page screenshot.
- `compare.mjs` diffs a candidate against the baseline, after removing anything that also differs between two runs of the original (live data, timing). It also pixel-diffs every screenshot pair.

Both sides are production builds served locally. Both talk to the same in-memory test API on
port 4400, which has no demo data and no access to production.

## 2026-12-09 — Phase 1 audit, Phase 2 baseline

- **Audit:** `NEXTJS-01-AUDIT.md`.
- **Release commits:** Release 1 and 2 were committed locally on `feature/community-spaces` (`0f7908c`, `9401312`), with the user's approval. Nothing was pushed.
- **Baseline captures:** `base1` and `base2` of the original production build, served by `vite preview` on port 5500 against the test API on 4400.
- **Found in the original, recorded as pre-existing (not migration regressions):** `useContentSSE` opens `/api/events/content` as a relative URL. On Vercel nothing serves `/api`, so in production live updates receive the app's HTML and retry. The migration keeps this behaviour unchanged.

## Stage 1 — Next.js shell (verified, committed `f52fe9c`)

Goal: the existing app running on Next.js 16.5.1, indistinguishable from the original.

- The root layout (`client/src/app/layout.tsx`) reproduces `client/index.html`: viewport, theme colour, icons, manifest, preconnects, the hero preload, the fallback SEO tags marked `data-rh`, the boot diagnostics panel and its script, and `<div id="root">`.
- A catch-all route (`client/src/app/[[...slug]]`) mounts the existing `App` in the browser. React Router still handles navigation, and nothing renders into `#root` on the server, so the boot panel's mount check behaves as before.
- The client entry (`app-entry.tsx`) does what `main.tsx` did: it clears the fallback tags before the first render and sets `window.__ARTINUMounted`.
- Environment variables: `import.meta.env.VITE_*` becomes `process.env.NEXT_PUBLIC_*`. `next.config.mjs` maps the existing `VITE_*` names onto the new ones, so current Vercel and `.env` settings keep working. Only `VITE_*`/`NEXT_PUBLIC_*` keys are read from the repo-root `.env`, never server secrets.
- The dev proxy (`/api`, `/uploads`) becomes Next.js rewrites. It is enabled outside Vercel only, exactly like Vite's proxy, which never ran in production.
- Tailwind CSS: `@tailwindcss/vite` becomes `@tailwindcss/postcss` at the same version (4.3.3).
- **Built with webpack (`next build --webpack`), not Turbopack.**
  - `@artinu/shared` is TypeScript written NodeNext-style: `export * from './constants.js'` for `constants.ts`.
  - Turbopack 16.5 has no extension alias, so it failed with 690 "Can't resolve './admin.js'" errors.
  - webpack's `resolve.extensionAlias` maps `.js` to `.ts`, exactly as Vite did.
  - Rewriting the shared imports instead would have changed the server's code.
- **Hero image preload:** emitted with React's `preload()`. A rendered `<link rel="preload">` came out twice, because React 19 hoists it into its resource list and also keeps the element.
- **Dependencies:**
  - Added `next` ^16.5.1 and `@tailwindcss/postcss` 4.3.3.
  - npm raised `sharp` from 0.35.3 to 0.35.6, within the declared `^0.35.3`, because Next.js depends on it.
  - Vite and its plugins stay installed until the cleanup stage.
- **tsconfig:** Next.js itself added `allowJs`, `incremental`, the `.next` type paths and `exclude: node_modules`. The client, shared and edge typechecks all pass.

### Stage 1 verification

- **Build:** `next build --webpack` succeeds. The single catch-all route is prerendered as static content, as `index.html` was.
- **HTTP:** the same status codes as the original for `/`, deep routes, unknown paths, `/api` through the local proxy, `/favicon.svg`, `/sitemap.xml` and `/robots.txt`. There is no `X-Powered-By` header.
- **HTML shell:**
  - All 16 fallback SEO tags are present.
  - The viewport, theme colour and colour scheme match.
  - There is one hero preload, and `#root` holds only React's comment markers, so the boot panel's check is unchanged.
- **Functional walk-through** (`walk.mjs`), with identical results on both builds and 0 failures:
  - CEO, Manager, Photographer and Venue each sign in through the form, click through every navigation item (25, 19, 15 and 11), are refused on restricted pages (the Manager sees the restricted screen on 6 Console areas, Community Insights included), and sign out.
  - Back and forward navigation: no full reloads and no app remounts on either build. Next.js's history handling does not interfere with React Router.
- **Visual comparison** (856 page-widths, `next1`):
  - 731 gradient differences are serialization only. Next.js's CSS minifier writes `0px` where Vite wrote `0%` for the first stop, and an explicit `100%` on the last. Both mean the same position and render identically.
  - The text differences are environment and timing: "signed in N minutes ago", the server's uptime and request share, and the site's own origin (port 5500 vs 5501).
  - The feed cards hidden on `/community` came from a capture race: the boot panel's hidden `<h1>` satisfied "any heading", so the scroll pass ran before the app mounted. A side-by-side browser probe shows both builds identical: 9 of 10 cards waiting for scroll, then 15 cards after scrolling, at 12,506px tall. The harness now waits for `window.__ARTINUMounted` before settling.
- **Visual comparison after the harness fix** (`next2`, 856 page-widths): 158 of 190 changed page-widths are gradient serialization or timing text. The other 32 are opacity and carousel states and photo versions captured at different moments. A timing-independent probe (`probe2.mjs`) shows them identical:
  - `/about`, `/spaces`, `/` and `/community` reveal the same number of elements, with none left hidden, at identical page heights.
  - `/gallery` shows the same photo version at every sampling time.
  - In total: no new overflow, no SEO change, no new console or page errors, no redirect change.
- **Performance, first measurement** (same gzip proxy for both, 3 cold loads per page):
  - Total blocking time is lower on every page: mobile `/` 509 → 145 ms, `/community` 4,192 → 2,039 ms.
  - JavaScript is about 5% smaller, with 10–20 fewer requests. CLS is identical.
  - But the app mounted about 1 s later on mobile (0.2–0.3 s on desktop), and `/community` was slower still. Stage 1 only started downloading the app after Next.js finished hydrating, where Vite starts as soon as the HTML arrives.
- **Fix: early app import.**
  - `client-app.tsx` starts `import('../app-entry')` as soon as its module runs in the browser, in parallel with hydration.
  - `clearBootstrapMeta()` moved from module scope into the mount effect. Removing layout-rendered head tags before React hydrates them would be a hydration mismatch.
  - Re-verified with the walk-through (0 failures, back/forward intact) and a 2-width capture of all 107 pages: no hydration errors, no page errors, no overflow, no SEO change.
  - Every remaining difference is gradient serialization, timing text, or data the run itself changed (view counts, the System page's recent-errors list). A side-by-side check of `/console/users` is identical.
- **Performance after the fix** (mobile profile: 4× CPU, 1.6 Mbps, 150 ms; 3 cold loads per page; medians, original → Next.js; `runs/perf-stage1-v2.json`):

  | Page | FCP ms | LCP ms | App mounted ms | TBT ms | JS gzip |
  |---|---|---|---|---|---|
  | `/` | 5,208 → 4,312 | 6,256 → 5,948 | 3,898 → 4,170 | 239 → 219 | 387 → 368 kB |
  | `/gallery` | 4,308 → 4,720 | 6,376 → 5,420 | 3,446 → 4,621 | 966 → 409 | 403 → 381 kB |
  | `/signin` | 3,540 → 3,348 | 6,252 → 5,416 | 3,238 → 3,356 | 937 → 456 | 382 → 379 kB |
  | `/community` | 3,728 → 3,304 | 8,740 → 6,240 | 3,298 → 3,378 | 2,664 → 952 | 389 → 368 kB |

  - LCP and TBT are better on every page. CLS is identical. There are 4–16 fewer requests.
  - The app now mounts within run-to-run spread on `/`, `/signin` and `/community`, where the per-run ranges overlap.
  - **Open item:** on `/gallery` the app still mounts later, at 3,783–4,622 ms against 3,212–3,884 ms. Its largest image still paints earlier. Stage 2 replaces this path for public pages: they become server-rendered. Re-measure `/gallery` then.

**Stage 1 status:** committed locally as `f52fe9c` on 2026-12-09, with the user's approval. Nothing pushed or deployed.

## Stage 2 — public pages rendered natively by Next.js (verified, committed `431a0f2`)

**Stage 2 status:** committed locally as `431a0f2` on 2026-12-10, with the user's approval, after a review of the full diff and a scan for credentials and environment files. Nothing pushed or deployed. Open item 1 below (`/artists?genre=`) and a signed-in header issue found later are resolved in Stage 3.

### The `/gallery` "startup delay": what it actually was

The Stage 1 measurement showed the app "mounting" 0.4–1.2 s later on `/gallery`. Investigated with a Chrome trace of the Stage 1 build against the original, on the same mobile profile with cold loads, 3 runs each (`trace.mjs`, `runs/trace-gallery-*.json`):

| Milestone (median ms) | Original | Stage 1 |
|---|---|---|
| App's own JavaScript requested | 26 | 1,446 |
| App's own JavaScript arrived | 2,250 | 2,435 |
| Gallery page code requested | 3,064 | 2,816 |
| Gallery data requested (`/api/users/artists`) | 5,206 | 3,984 |
| First photograph arrived | 6,044 | 5,492 |
| Largest Contentful Paint | 4,647 | 4,870 (ranges overlap) |
| `__ARTINUMounted` marker | 2,795 | 3,119 |

- **Cause:** the delay was in the marker, not in the page.
  - The original sets `window.__ARTINUMounted` synchronously right after calling `createRoot().render()`, before React has rendered anything.
  - Stage 1 set it in an effect after the app's first commit.
  - The two numbers measure different moments, and the gap is that difference.
- **Evidence:** on every milestone a visitor experiences (the page's code, its data, the first photograph), Stage 1 was already as early as the original or earlier. The largest paint was within run-to-run spread.
- **Real but compensated:** Stage 1 requests the app's JavaScript in two waves.
  - The framework comes first. The app is requested only once the framework has run (1.4 s later), because `client-app.tsx` imports it from inside the framework's module graph.
  - The original sends one larger wave (354 kB) straight from the HTML.
  - The smaller first wave and the lighter main thread make up the difference.
  - Stage 2 removes the two-wave path for the public pages: their code is referenced from the HTML directly and their data is in the HTML.

### What changed

- **Routes:** `src/app/(public)` holds 15 routes:
  - `/`, `/spaces`, `/gallery`, `/gallery/[artworkId]`;
  - `/artists`, `/artists/[slug]`;
  - `/about`, `/lets-talk`;
  - `/join`, `/join/apply`, `/join/submitted`;
  - `/in-spaces`, `/in-spaces/[slug]`;
  - `/legal/[document]`, `/help`.
- **Route files:**
  - Each route has a server `page.tsx`, which provides the metadata, the cache lifetime and the server data, plus a client `view.tsx` that renders the existing page component unchanged.
  - Pages without API data are static and re-rendered hourly. Pages with data re-render at most every minute. Record pages render on first request and are cached for 5 minutes, as the edge middleware's previews were.
- **Metadata** (`lib/page-head.tsx`, `features/public/entity-meta.ts`):
  - Every tag the app wrote in the browser through `MetaTags` and `EntityMeta` is now produced on the server, from the same functions and records: title, description, canonical, robots, Open Graph, Twitter and JSON-LD.
  - The pages' own metadata code moved, verbatim, into shared functions that both the page and `generateMetadata` call.
  - In the native pages, `MetaTags` and `EntityMeta` stand down (`components/seo/head-owner.ts`).
- **Data** (`lib/server-prefetch.ts`):
  - The server fetches what each page's components ask for, under the same React Query keys and through the same service functions. It hands the data over inside the page (`HydrationBoundary`).
  - The data is marked stale, so the browser refetches on mount exactly as before: a cached page never delays a content change.
  - One 3-second budget per render. Anything slower is left to the browser, as it always was, and an API that is asleep can never block or fail a page.
- **Link previews:**
  - The record pages' HTML now carries their own Open Graph tags for every reader. That replaces the Vercel edge middleware, which answered only recognised crawlers.
  - `htmlLimitedBots` includes every crawler the middleware served, so they receive the tags inside `<head>`.
- **Sitemap and robots:**
  - `app/sitemap.ts` ports `scripts/generate-sitemap.mjs`, rule for rule.
  - Generation is held to 50 s, because Next.js gives a page 60 s at build time. It regenerates hourly.
  - `public/robots.txt` is unchanged. `public/sitemap.xml` (the dev fallback) was removed, because it would conflict with `app/sitemap.ts`.
- **Navigation:**
  - `lib/next-router-bridge.tsx` gives the existing components a React Router context whose location comes from Next.js and whose navigation goes through the Next.js router. Their `Link`, `NavLink`, `useNavigate`, `useParams` and `useSearchParams` keep working with no edits.
  - The single-page app (`[...slug]`) hands its own links to native pages over to Next.js (`createAppRouter` in `routes/router.tsx`), so the visitor always gets the native page.
- **Providers:** the providers moved to the root layout (`components/AppProviders.tsx`). The session, the query cache and the live-update connection persist across native pages and the single-page app. The DOM inside `#root` is unchanged.
- **Boot panel:** the boot script now creates the panel itself, and "app is up" means `#root` has a `<main>` or `<header>`. Its markup in the layout would have been removed before hydration on server-rendered pages.
- **Hydration safety:**
  - Browser-only state is read one render after hydration. This covers the gallery's localStorage first page, the support-session banner and reduced motion (`lib/hydration.ts`, `lib/motion.ts`).
  - The footer year suppresses a New Year mismatch.
  - `Photo` takes an image the browser finished before hydration as loaded.
  - Entrance-motion elements carry `data-reveal`, so reduced-motion visitors get the original appearance from the first paint (`components/motion/reveal.tsx`, `globals.css`).
- **Let's Talk:** the route, layout and metadata are native. The body renders in the browser right after hydration: its first render depends on `?type=` and on today's date, which a static page cannot know.

### Verification so far (Stage 2 build on port 5502 against the original on 5500)

- **Routes (`routes-check.mjs`): 0 problems.**
  - Status codes: every public, single-page-app, unknown and case-variant address returns 200, as before.
  - Legacy redirects: the five `/artists/*.html` addresses redirect 308 to `/`, as `vercel.json` specifies.
  - Headers: security headers as in `vercel.json`, no `X-Powered-By`, and static assets cached as immutable.
  - `robots.txt`: byte-identical.
  - Sitemap: identical to the original generator's output against the same API (30 URLs, the same dates and images).
  - **Behaviour change:** a trailing slash (`/gallery/`) now redirects 308 to `/gallery`. Vercel served it as 200 with the app.
- **SEO (`seo-check.mjs`): 23 of 23 pages identical.**
  - Every head tag in the server HTML, and again after hydration, equals what the original wrote after its JavaScript ran.
  - Crawlers that read the original's HTML got 6–17 wrong tags on these pages.
- **Link previews:** WhatsApp, Facebook, X, LinkedIn, Slack, Telegram, Discord, Pinterest and Instagram all receive complete tags in `<head>`, and the share image loads.
  - The card's title is now the page's own ("Title by Photographer | ARTINU"); the middleware wrote "Title — Photographer".
  - Its description is the page's meta description.
- **Functional flows (`flows.mjs`, both builds): 9 flows, 0 differences, 0 new errors.**
  - Native ↔ single-page-app navigation, including Back and Forward, with no full reloads.
  - Gallery search, sort, lightbox and the photograph's page.
  - The artist genre filter in the address, and deep links to it.
  - The application form's submission, carrying navigation state to `/join/submitted`, including after a reload.
  - Let's Talk `?type=` presets.
  - Signed in: the account menu, Dashboard and back, and sign-out on native pages.
  - A legal page opened at a section, and "not found" leading into the site.
- **Hydration (`hydration-check.mjs`):** no hydration errors on any public page, signed out, signed in or with reduced motion requested.
  - The first run caught reduced-motion mismatches on five pages. They were fixed with `lib/motion.ts`.
- **Visual comparison, first pass (`s2a`, 856 page-widths):** two real regressions found and fixed.
  - **Photographs stuck invisible on server-rendered pages.**
    - `Photo` starts at opacity 0 and fades in from its `onLoad` handler.
    - A photograph in the server HTML can finish loading before React hydrates, and React never hears that event, so the photograph stayed behind its blur for good. A failed load would likewise never show its fallback.
    - **Fix:** `components/ui/photo.tsx` checks once on mount whether the browser has already finished the image.
  - **Reduced motion left `StaggerItem` content invisible and 14 px low.**
    - The server renders the full-motion starting state. With reduced motion the item has no animation at all, so once the visitor's preference arrives the item is stranded in that state.
    - The harness captures with reduced motion requested, which is how this showed up.
    - **Fix:** a `data-reveal` attribute on the entrance-motion elements and two `prefers-reduced-motion` rules in `globals.css`. They give reduced-motion visitors the original appearance from the first paint, before any script: no movement, a fade where there was one, `StaggerItem` simply shown. In the single-page app the rules change nothing.
  - Both fixes were confirmed by a targeted re-capture (18 page-widths: nothing moved, no invisible images).
  - **About page under reduced motion:** a third fix. Its scroll-linked parallax values are fixed when created, so with the hydration-safe hook they kept the full-motion ranges. `AboutPage` uses `reduced` only for animation values that framer-motion writes itself, so it is back on framer-motion's own hook, its original file. That is the original reduced-motion behaviour, with no hydration error.
- **Visual comparison, final pass** (`s2b`, 856 page-widths; About re-captured as `s2about`):
  - **Tallies:** 568 identical, and layout changes on 9 page-widths (from 54). Nothing changed in SEO, overflow, errors or redirects.
  - **No new errors:** the 24 captures with console errors are the same 404s as the original's (records that do not exist).
  - **Every remaining difference:**
    - **Gradient notation:** `0%` written as `0px`, also in `oklab()` colours. It renders the same.
    - **Calendar effects:** this run crossed midnight, so "24 days ago" reads "25 days ago", "9 December" reads "10 December", and the `/lets-talk` calendar disables one more past day.
    - **Timing text:** Console uptime and request share; "signed in N minutes ago".
    - **Image resolution:** some photographs are a different `srcset` file.
    - **One timing flake:** a reveal on `/artists` at 1920 px had not fired under four parallel captures. Three repeat captures on each build show it visible every time.
    - **The original's capture hides content:** at 320 px both original baselines leave several About sections hidden (a quote, two photographs, two text blocks), because their reveals never fired during the capture's fast scroll. Stage 2 shows them.
  - **Screenshots** (`_migration-harness/report-stage2/index.html`, original | Stage 2 | differing pixels, top 2,600 px):
    - 24 of 28 key page-widths are pixel-identical.
    - The home page and About at 1440 differ by 0.40% and 0.13%, from reveal timing, and Let's Talk at 390 by 0.01%.
    - The gallery at 1440 shows 30%. That is the screenshot method: Chrome stretches the viewport to the page's height to shoot a full page, and the original re-flows its masonry at that moment. The element fingerprints, taken at the real 1440×900 viewport, are identical in both builds, and so is a plain viewport screenshot (`tmp/gallery-viewport.png`).
  - **Explained, not regressions:**
    - The `/lets-talk` calendar greys out one more day: the baselines were captured on 9 December and this run after midnight on 10 December.
    - Timing text on the Console pages, as in Stage 1.
    - Gradient notation on the single-page-app pages, as in Stage 1.
    - **Image resolution:** some photographs are the same picture at another resolution. For example, an artist's work tile loads its 400 px file where the original used the 1600 px one. The server HTML starts all a page's images at once, while the app rendered them in sequence, so the browser's `srcset` choice (which prefers a file it already has) can differ.
- **Performance** (`perf.mjs`; the same gzip proxy for both builds and 3 cold loads per page, as in Stage 1; medians, original → Stage 2; `runs/perf-stage2*.json`):

  Phone profile: 4× CPU, 1.6 Mbps, 150 ms.

  | Page | FCP ms | LCP ms | CLS | Blocking from start ms | Busy until ms |
  |---|---|---|---|---|---|
  | `/` | 5,052 → 1,676 | 7,872 → 4,460 | 0.211 → 0.0004 | 3,819 → 2,020 | 8,390 → 6,061 |
  | `/gallery` | 4,520 → 2,324 | 6,600 → 6,072 | 0.211 → 0.0002 | 3,272 → 1,442 | 7,749 → 5,775 |
  | `/gallery/[id]` | 5,552 → 1,784 | 8,888 → 5,316 | 0.165 → 0.001 | 4,006 → 1,574 | 8,162 → 5,575 |
  | `/artists` | 4,840 → 1,824 | 7,792 → 5,692 | 0.211 → 0.0004 | 2,323 → 1,634 | 6,250 → 5,490 |
  | `/artists/[slug]` | 4,616 → 1,816 | 7,000 → 5,044 | 0.446 → 0.007 | – | – |
  | `/about` | 4,828 → 2,108 | 7,704 → 6,196 | 0.411 → 0.202 | – | – |
  | `/signin` (app) | 3,856 → 1,056 | 6,684 → 5,940 | 0 → 0 | 2,157 → 1,025 | 6,530 → 5,018 |
  | `/community` (app) | 4,072 → 1,080 | 8,656 → 6,216 | 0.0004 → 0.0004 | – | – |

  FCP, LCP and CLS are from `perf-stage2`. The two blocking columns are from `perf-stage2-blocking`, a second run on the same builds and the same profile, made to add those measures.

  - **Blocking time:**
    - Measured the standard way (long tasks *after first paint*), blocking time rose on most native pages, for example 973 → 1,817 ms on `/gallery`.
    - That window starts at first paint, which server rendering moved 2–4 s earlier. The original's long tasks ran before its late first paint and were never counted.
    - Counted from navigation start, Stage 2 blocks the main thread 30–60% less on every page measured, and finishes its startup work 0.8–2.6 s earlier.
  - **Desktop** (no throttling): first paint is earlier everywhere and the largest paint earlier or equal, except `/` (808 → 884 ms). CLS drops from about 0.22 to 0.0003. Blocking time is 0–149 ms on both, apart from `/` going 0 → 139 ms.
  - **JavaScript and requests:** JavaScript transferred is within ±4% (346–400 kB). Native pages make 4–19 more requests, because their images are now in the HTML and start at once.
  - **`/gallery` trace on Stage 2:**
    - The first photograph is requested at about 40 ms, straight from the HTML (original 5,861 ms), and arrives at about 1.8 s (original 6.0 s).
    - It becomes visible once the page hydrates, because `Photo` fades photographs in from JavaScript, as before.
    - Showing server-rendered photographs without waiting for hydration is possible and would bring the largest paint forward further. It is left as a proposal.
- **Final build:**
  - All nine functional flows again identical (`runs/flows-stage2-final.json`), and no hydration errors (`runs/hydration-stage2-final.log`).
  - The role walk-through (`walk.mjs`) gives identical results on both builds, with 0 failures:
    - CEO, Manager, Photographer and Venue sign in through the form and open every navigation item by clicking (25, 19, 15 and 11);
    - each is refused on every restricted page and signs out;
    - there are no full reloads or remounts, and no page errors.
  - Shared, server, client and edge typechecks pass.
- **Local-harness artefact, not a regression:**
  - In a reused browser tab, a full page load sometimes waits 18–50 s. The original waits longer, about 50 s against 18–23 s.
  - Both local servers proxy the app's live-update stream (`useContentSSE`'s relative `/api/events/content`). On Vercel that address serves no stream.
  - The capture and performance tools use a fresh browser context per page and are unaffected.

### Stage 2: behaviour changes, open items and what was not tested

- **Behaviour changes, deliberate:**
  - **Trailing slash:** `/gallery/` redirects (308) to `/gallery`, Next.js's default. Vercel served it as 200.
  - **Link-preview text:** a shared photograph's card now uses the page's own title and description ("Title by Photographer | ARTINU"). The edge middleware wrote "Title — Photographer" and its own blurb. The image is the same 1200 px resized copy.
  - **Hero preload:** the homepage hero preload is requested by `/` and the single-page app's addresses only, no longer by every public page, where it competed with the page's own photographs.
- **Open items:**
  1. **`/artists?genre=…` or `?q=…` opened directly:**
     - The server renders the unfiltered directory. A cached static page cannot see the query string, and the filter applies once the page hydrates.
     - The original showed nothing until its JavaScript ran.
     - Options: render filtered addresses per request (slower for those links), or hide the directory until hydration when the address carries a filter.
  2. **Let's Talk:**
     - Its body renders in the browser after hydration. Its first render depends on `?type=` and today's date.
     - The frame and metadata are server-rendered.
  3. **`/in-spaces` and `/in-spaces/[slug]` are `noindex`** (pre-existing): `lib/seo.ts` has no entry for them, so they fall into the "not found" defaults. This was kept, not fixed.
  4. **Photographs wait for hydration:**
     - Server-rendered photographs download early but become visible only after hydration, because `Photo` fades them in from JavaScript.
     - Showing them as soon as they load would bring LCP forward. Proposed, not done.
  5. **Reduced motion:**
     - The homepage hero and the typed headings show their full-motion first state until hydration, then switch.
     - `StaggerItem` and the reveals look as before from the first paint (`data-reveal`). The About page is unchanged.
  6. **Stage 5 (deployment), needing approval:**
     - Switch the Vercel project to Next.js with root directory `client`.
     - Move `vercel.json`'s redirects and headers out; `next.config.mjs` has them.
     - Retire the root `middleware.ts`.
     - Drop `npm run sitemap` from the root `build` script.
     - Set `NEXT_PUBLIC_API_URL`, or keep `VITE_API_URL`, which is mapped.
- **Not tested:**
  - An account whose home is `/`: no such test account. The hand-over path it would use is the one tested.
  - Gallery infinite scroll beyond page 1: the test data has 15 photographs, fewer than one page of 24.
  - Real Supabase image resizing in previews: the test environment stores images locally.
  - Vercel's runtime: ISR, function limits and crawler handling there. That happens at deployment.

## Stage 3 — the community rendered natively by Next.js (verified, committed `4e00b68`)

Approved by the user on 2026-12-10 after the Stage 2 commit, with the same zero-regression standard. Everything stays local.

### What the server renders, and what stays in the browser

- **The rule:** the server renders what is the same for every visitor and every clock. Anything that depends on the visitor stays in the browser, exactly as before.
- **Why the feed and posts can't be server-rendered:**
  - The community API answers per visitor. Every call carries the browser's visitor ID, and signed-in calls carry the session token.
  - It returns whether you have appreciated or saved each photograph, whom you follow (and leaves a photographer's own card out of Discover), and the "Recommended for you" list. The feed itself is personal.
  - The server has neither the visitor ID nor the token, because sign-in lives in `localStorage`/`sessionStorage`. Moving it into cookies would be an authentication change, which this migration must not make.
  - Rendering that data on the server would show a signed-in photographer their own card and wrong Follow buttons, then correct them after hydration.
- **Per page:**

| Page | Server renders | Browser renders, as before |
|---|---|---|
| `/community` (feed) | frame, heading, tabs, category chips, placeholders, head | the photographs |
| `/community/discover` | frame, heading, search fields, chips, placeholders, head | shelves and results |
| `/community/explore` | frame (wide layout), head | the map (Leaflet needs a browser from import) |
| `/community/spaces` | frame, heading, **every installation**, head | — |
| `/community/themes` | frame, heading, placeholders, head | the list (dates and Open/Closed depend on the visitor's clock and time zone) |
| `/community/themes/[slug]` | frame, placeholder, head with the theme's title and cover | the theme, its entries, the photographer's Enter panel |
| `/community/p/[id]` | frame, placeholder, head with the photograph (share previews) | the photograph with this visitor's appreciation, save and follow state |
| `/community/saved`, `/community/activity` | frame, the app's loading placeholder, head | the page, after hydration (it belongs to the signed-in visitor) |

- `/studio/community/*` (the same pages inside the Studio) stays in the single-page app until Stage 4.

### What changed

- **Routes:** `src/app/(community)` has a layout, `community-shell.tsx` (the same `CommunityLayout`, given its page as children, inside the React Router bridge) and one route per page. The single-page app hands navigations to these addresses over to Next.js (`routes/router.tsx`). The Studio's copy of the routes is untouched.
- **Head:** each page's `EntityMeta` props moved unchanged into `features/community/entity-meta.ts`, used by the pages and by the routes. `lib/page-head.tsx` gains `buildEntityHead`: the community never had `MetaTags`, so its heads have no `robots` tag, no `og:locale` and no route JSON-LD, unlike the public pages. A post's and a theme's head are built from an anonymous server request made directly to the API, without a visitor ID: the server is not a visitor.
- **Address twins:** this resolves Stage 2 open item 1, and covers the community's own filters.
  - Pages whose first paint depends on the query string are rewritten by `next.config.mjs` to a twin of the page that renders with it. The visitor's address doesn't change.

    | Address | Served by |
    |---|---|
    | `/artists?genre=…` | `/artists/genre/[genre]`, built ahead for every genre and cached like `/artists` |
    | `/artists?q=…` | `/artists/_search`, rendered per request within the 3 s data budget |
    | `/community?tab=…&category=…` | `/community/_search`, per request, with no API call |
    | `/community/discover?q=…&city=…&group=…&category=…` | `/community/discover/_search`, per request, with no API call |

  - `lib/next-router-bridge.tsx` maps the twins' paths back to the visible address. `RouteParams` takes the server's query string for hydration.
  - Direct visits to a twin's own path redirect (307) to the address it serves.
  - Discover reads `?q=` and `?city=` only on its first render. Without a twin, a hydrated page would have dropped them entirely.
- **Scroll:**
  - Measured on the original: navigations never scrolled, except that public pages went to the top through `PublicLayout`'s `ScrollToTop`. The community kept its position, clamped to the new page's height.
  - Next.js scrolls to the top on every navigation, which Stage 2 had kept for navigations it started. The bridge and the app's hand-over now pass `scroll: false`, so `ScrollToTop` alone decides, as it always did.
- **Signed-in visitors on server-rendered pages:** a gap missed in Stage 2.
  - The header's "Sign In", and the community's "Join the ARTINU community" card, rendered for everyone until the session was restored after hydration. On a slow phone that was seconds; in the original, about the length of the session request.
  - A head script (`app/session-restore.ts`) marks the page as restoring a session when a token is stored. Elements marked `data-signed-out-only` keep their space but stay hidden until `components/SessionRestoreSignal.tsx` sees the session settle.
  - Visitors without a token see no change. Nothing about sign-in itself changed; `lib/api.ts` only exports its storage key.

### Stage 3 verification (build on port 5502, original on 5500, test API on 4400)

- **Build and types:** `next build --webpack` passes with 37 pages. The genre twin is built ahead for all 10 genre values (`all` plus nine). The repository typecheck passes: shared, server, client and edge.
- **Routes** (`routes-check`, `runs/routes-stage3.json`): 0 problems.
  - Every community page, filtered address and Studio community page returns the original's status.
  - The twins' own paths redirect (307) to the address they serve; the original showed its not-found page there.
  - Headers, `robots.txt` and the sitemap (30/30) are unchanged.
  - Link previews for 9 crawlers plus a browser are complete for a community post (with the photograph) and a theme. The old edge middleware returned nothing for both, so crawlers got the generic card.
- **SEO** (`seo-check`, `runs/seo-stage3.json`): 36/38 pages identical to the original after JavaScript, including all community pages and the four filtered addresses. The 2 differences are a not-found post and theme: the original leaves an empty `<title>` element and Next.js writes none. Both show no title.
- **Raw HTML of filtered addresses:**
  - `/artists?genre=street`: a cache HIT built ahead, listing "2 photographers" with the Street chip pressed. Plain `/artists` lists 6.
  - `/artists?q=test`: the search box is filled.
  - `/community?tab=featured&category=street`: Featured and Street are selected.
  - Discover with `?q=raj&city=Bengaluru`: both fields are filled.
- **Functional flows** (`flows`, 21 flows, both builds): 0 differences.
  - F1–F9, the public site, are unchanged. F8 differed once under load, on the original's side; re-run on a quiet machine, it matches.
  - F10: anonymous appreciation persists across a reload and is withdrawn.
  - F11: save, comment and delete, signed in.
  - F12: feed tabs and categories, in the address and from it on reload.
  - F13: Discover shelves, search and city deep links, chips.
  - F14: the map shows 8 pins, and a pin opens its preview.
  - F15: Spaces categories and all four layouts.
  - F16: themes list and detail, as a visitor and as a photographer.
  - F17: Collections and Activity, signed out and in.
  - F18: public, community and app navigation with Back and Forward, and an unknown address redirecting to `/community`.
  - F19: the Studio's community stays inside the Studio.
  - F20: the phone's bottom navigation.
  - F21: Follow and Unfollow from Discover.
- **Scroll** (`scroll-probe`): identical on both builds at 390 px and 1440 px.
  - Feed → post: 0 px and 103 px.
  - Back: 1400 px.
  - Feed → Discover: 900 px and 0 px.
- **Hydration** (`hydration-check`, a fresh context per page, 40 pages in each of 4 modes: signed out, signed in, reduced motion, browser in Los Angeles): 160 loads.
  - 0 hydration errors and 0 errors other than the API 404s of the four not-found records, which the original logs too.
  - The boot panel never appeared.
- **Signed-in visitor** (`session-probe`, CPU slowed 4×, median of 3): the time a signed-in visitor sees "Sign In" or the "Join" card is 0 ms on `/`, `/gallery` and `/community`. The original showed it for 0–25 ms.
- **Visual** (`capture`, 856 page-widths):
  - 0 capture errors and 0 sideways overflow.
  - Against Stage 2: 724 identical. The other 132 are explained:
    - 92 differ in relative-time text only, because the day changed.
    - 11 differ in which image size the browser picked.
    - The Console differences come from the API's runtime logs and the users list, reset when it restarted from its snapshot.
    - Motion-timing noise on About.
    - A 14 px shift in the feed is data-driven: the untouched Studio copy shows the same shift.
    - Two portfolio tiles on one photographer page were reordered, again data.
  - Against the original: 529 identical, the rest the same categories plus Stage 2's explained ones.
  - Composites in `_migration-harness/report-stage3/`: every community page is within 0.3% of the original at 390 px and 1440 px, except `/community` at 1440 px. There, the original's capture is missing an unrendered card, which the Stage 2 capture shows.
- **Performance** (`perf`, cold loads, median of 3; FCP, LCP, TBTall and busyUntil in ms):

  Phone:

  | Page | FCP | LCP | TBTall | busyUntil | CLS |
  |---|---|---|---|---|---|
  | `/community` | 4940 → 1128 | 9016 → 7972 | 5849 → 3704 | 10866 → 7712 | 0.0004 → 0.001 |
  | `/community/discover` | 4544 → 1100 | 7544 → 1584 | 5381 → 3054 | 10674 → 8897 | 0.0002 → 0.0005 |
  | `/community/p/[id]` | 4456 → 1076 | 8892 → 7760 | 3906 → 3693 | 8841 → 7681 | 0.0036 → 0.0036 |
  | `/community/spaces` | 4580 → 1156 | 8764 → 5208 | 3101 → 2026 | 7875 → 5578 | 0.0002 → 0.0015 |
  | `/artists?genre=street` | 5716 → 1116 | 8196 → 7496 | 3323 → 2838 | 7817 → 7489 | 0.2107 → 0.0003 |

  Desktop:

  | Page | FCP | LCP |
  |---|---|---|
  | `/community` | 364 → 220 | 1232 → 920 |
  | `/community/discover` | 380 → 216 | 1240 → 896 |
  | `/community/p/[id]` | 340 → 200 | 1056 → 748 |
  | `/community/spaces` | 440 → 264 | 1140 → 712 |
  | `/artists?genre=street` | 600 → 296 | 940 → 740 |

  - TBT counted after FCP rises on three phone pages, because FCP now comes 3–4 s earlier and startup work falls inside the window (as in Stage 2). Counted from the start of the load, blocking is lower on every page.
  - JavaScript transferred is within ±3%.

### Stage 3: behaviour changes, open items, not tested

- **Deliberate changes:**
  - The twins' internal paths redirect.
  - Community link previews now carry the post's photograph and title.
  - A signed-in visitor no longer sees "Sign In" while the session is restored. The account avatar appears once the session returns, which on a fast connection is 0.5–1.5 s later than in the original, because the request starts at hydration. Until then the slot is empty.
- **Content that loads in the browser, by design:**
  - The feed, posts, Discover results and theme entries: per-visitor data.
  - The themes list: dates depend on the visitor's clock.
  - Collections and Activity, and the map.
  - Server-rendering the personal data would need the session in a cookie, an authentication change outside this migration.
- **Not tested:**
  - Entering a weekly theme: the test theme is not open for entries. The flow covered the panel's absence for a visitor and for a photographer.
  - The "Nearby" tab's location prompt in a real browser (geolocation).
  - Feed infinite scroll past page one: the test data has 15 photographs.
  - Vercel's runtime: twins, ISR and redirects there. That happens at Stage 5.
- **Deployment note (Stage 5):** server-side data requests come from the server's IP. If the API's rate limiter counts per IP, the Next.js server should be exempted. ISR keeps the volume low; `/artists?q=` renders per request.

**Stage 3 status:** committed locally on 2026-12-10 with the user's approval, as three commits:
- `a41d4d1`: the artists genre-filter rendering fix.
- `bc9bb1d`: the signed-in header fix.
- `4e00b68`: the community migration.

Each diff was inspected before committing. Nothing was pushed or deployed.

## Stage 4 — Studio, Space and Console on Next.js routing; React Router removed (verified, committed `e4130de`)

Approved by the user on 2026-12-10. No redesign, no schema, API or authentication-architecture changes, and no weaker permissions.

### Audit: what used React Router

- **Imports:** 100 files imported `react-router-dom`.
- **What screens used:** `Link` (82 files), `useNavigate` (25), `useSearchParams` (13), `useParams` (11), `useLocation` (10), `Outlet` (5 layouts), `NavLink` (4), `useMatch` (2) and `Navigate` (guards).
- **Infrastructure:** `createBrowserRouter`, `RouterProvider`, `matchRoutes` (DashboardShell's active row), `useRouteError` and `isRouteErrorResponse` (the error screen), the bridge's `Router`/`Routes`/`Route`, and the live `router` object (DashboardShell's pending-navigation signal).
- **Addresses:** none relative. Every `to` and `navigate()` is absolute, a query string or a hash. Options in use: `replace`, `state`, and `target` on links.
- **Route table:** about 110 routes.
  - Public and community, already native.
  - Guest-only sign-in and registration.
  - Three unguarded email-link pages.
  - The account (any role).
  - Space (`space_owner`), Studio (`artist`, with its own copy of the community) and Console (internal roles, with module and permission guards per section).
  - Redirects: `/register` → `/register/artist`, `/console/accounts` → `/console/finance`, `*` under `/community` and `/studio/community`.
  - A `*` not-found page.

### What changed

- **`src/lib/router.tsx`** replaces `react-router-dom`. It provides the same names and signatures, on Next.js:
  - `Link`, `NavLink`, `Navigate`, `Outlet`, `useLocation`, `useNavigate`, `useSearchParams`, `useParams`, `useMatch`, `matchPath`, `matchRoutes` and `createPath`.
  - It keeps React Router's rules: same-page query and hash changes go straight to the address bar; navigation state lives at `history.state.usr`; React Router's resolution of `#hash` and `?query`; NavLink's active rule, `active` class and `aria-current`; replace when linking to the current address; React Router's route ranking for the dashboard's active row; and no scrolling on navigation.
  - The bridge's address store moved in. `NavigationProvider` sits once in the root layout. `usePendingPathname` gives the dashboard sidebar its same-frame response.
  - Every import changed from `'react-router-dom'` to `'@/lib/router'`. No screen's code changed otherwise.
- **`src/app/(app)`:** 105 generated route files, one per entry of the old table, with the same parameter names.
  - Each guard (`GuestOnlyRoute`, `ProtectedRoute` with the same roles, `ModuleRoute`, `PermissionRoute`) sits in the `layout.tsx` of the folder it guarded.
  - Each area layout (`SpaceLayout`, `ArtistLayout`, `ConsoleLayout`, `StudioCommunityLayout`) renders through `OutletProvider` and its unchanged `<Outlet />`.
- **Browser-only, as before:** these screens still render only in the browser, because their data needs the session, which lives in the browser. `app-shell.tsx` sends `index.html`'s fallback head and an empty frame, renders the screen straight after hydration, and sets `__ARTINUMounted`. Heads come from react-helmet-async, as before. Every route is built ahead (`force-static`); only the three address twins render per request.
- **Errors:** `error.tsx` in `(app)`, `(public)` and `(community)` renders the same `RouteError` screen. `RouteError` now takes the error as a prop.
- **Not found:** the root catch-all renders the not-found page in the public frame, still with status 200. `/community/*` and `/studio/community/*` redirect as before.
  - Mis-cased addresses redirect to their lowercase form. React Router matched case-insensitively, while Next.js routes are case-sensitive.
- **Removed:**
  - `routes/router.tsx`, `App.tsx` and `main.tsx` (the Vite entry), `app/app-entry.tsx`, `app/[...slug]/client-app.tsx` and `lib/next-router-bridge.tsx`.
  - `client/index.html` and `client/vite.config.ts`.
  - The packages `react-router-dom`, `vite`, `@vitejs/plugin-react` and `@tailwindcss/vite`, from `client/package.json` and the lockfile.
  - The `window.__ARTINUMounted` declaration moved to `src/global.d.ts`.
  - No code, config or lockfile reference to React Router or the bridge remains.
- **`lib/server-prefetch.ts`:** a 429 or 408 from the API is now "unknown", not "missing". See below.

### API rate limiting: findings (no security policy changed)

- **The limits** (`server/src/middleware/index.ts`), via `express-rate-limit` with the default in-memory store, one per API instance:

  | Limiter | Applies to | Limit |
  |---|---|---|
  | `apiLimiter` | all `/api` | 300 requests a minute per client IP |
  | `authLimiter` | sign-in routes | 20 per 15 minutes |
  | `uploadLimiter` | uploads | 40 a minute |

  - The client IP comes from `X-Forwarded-For`, because of `trust proxy 1`.
  - All three are skipped in development, which is why local tests never hit them.
  - The community's own burst limits (`allowBurst`) apply only to appreciations and other writes. The Next.js server never writes.
- **What the Next.js server adds:** browser traffic is unchanged (every page still fetches its data in the browser). The server adds its own reads, counted against its outgoing IP:
  - ISR refreshes, at most one per page per `revalidate` window (60 s to 1 h).
  - The first visit to each uncached photograph, photographer, location, post or theme page: 1–3 reads.
  - Every `/artists?q=` request: 2 reads.
  - Normal traffic stays well under 300 a minute. A crawler requesting many uncached record pages in one minute could pass it, if the server's requests leave from one IP. Vercel's outgoing IPs vary, so this is not guaranteed either way.
- **The risk this exposed, and the fix:** the server's lookup treated any 4xx as "this record does not exist". A 429 would have cached an existing photograph's page as "not found" (`noindex`) for five minutes. `lookup()` now treats 429 and 408 as "unknown": the page renders as while loading, the browser fetches the record, and the next refresh tries again. The API, its limits and its policies are unchanged.
- **Recommendation for Stage 5 (needs approval; no change made):** watch the API's 429s from the Next.js server after deployment. If needed, exempt the server's reads with a signed header, or raise its limit; neither should weaken limits for browsers.

### Carried forward from Stage 3: still to verify before production approval

1. **Entering a weekly theme:** the test data has no theme open for entries. Verify with a theme opened in a staging copy before production approval.
2. **The feed's "Nearby" tab** with real browser location sharing: verify manually in a real browser before production approval.
3. **Feed infinite scroll past page one:** the test data has 15 photographs. Verify with more than 10 published photographs (the page size is 10) before production approval.

### Stage 4 verification (final build on 5502, original on 5500, test API on 4400)

- **Build and types:** `next build --webpack` passes: 111 pages, all built ahead except the three address twins. The repository typecheck passes: shared, server, client and edge.
- **Dependencies:** no reference to `react-router`, `react-router-dom`, the bridge, `RouterProvider` or `createBrowserRouter` remains in code, configuration or the lockfile.
  - `package-lock.json` drops 109 entries (React Router and Vite's tree).
  - The 8 entries it adds were already in the lockfile and were only moved by npm.
- **Role walk-through** (`walk.mjs`: CEO, Manager, Photographer and Venue; sign-in through the form, every navigation item clicked, restricted pages by URL, sign-out, Back/Forward without reloading): 0 failures on both builds. All 245 recorded values are identical.
- **Access matrix** (`access-matrix.mjs`: 5 roles × 40 direct URLs, including query parameters, unknown sections, email links and mis-cased addresses, plus a three-click Back/Back/Forward history per signed-in role): 204 checks.
  - Final address, heading, restricted screen and sign-in prompt are identical everywhere except two kinds of address:
  - **Mis-cased addresses** (`/Studio`, `/CONSOLE/users`) now redirect to their lowercase form, then reach the same page with the same access outcome for every role.
  - **`/verify-email` and `/confirm-email-change` with an invalid token:** the original never leaves "Confirming…" (measured to 9 s). The page's one-time request, inside React Router's lazily loaded, Suspense-wrapped route, loses its result. On Next.js the same unchanged page shows its designed "That link did not work". This is a pre-existing defect that Stage 4 incidentally removes. `/reset-password` behaves the same on both.
- **Functional flows** (21, both builds): identical.
- **Routes** (`routes-check`, 87 addresses including every new app route): 0 problems. Every status matches the original. Headers, `robots.txt`, the sitemap and link previews are unchanged.
- **SEO:**
  - All 38 server-rendered pages are as in Stage 3: 36 identical, plus 2 empty-title equivalents.
  - The browser-rendered screens (`/signin`, registration, password reset, not-found) match the original after JavaScript. Their raw HTML carries `index.html`'s fallback head, as the original's did.
  - The visible title is identical everywhere. An extra empty, React-owned `<title>` element is present, as with the Stage 1–3 catch-all.
- **Hydration** (48 pages × 4 modes: signed out, signed in, reduced motion, Los Angeles time zone; a fresh context per page): 192 loads, 0 hydration errors, 0 errors other than the four not-found records' API 404s, and the boot panel never appeared.
- **Visual** (856 page-widths, API reset to its snapshot, rebuilt, nothing else running): 0 capture errors and 0 sideways overflow.
  - Against Stage 3: 810 identical. The 46 others are data that the test runs change: view counters, the System page's event log, a user row, the community feed's order, relative times, and an image caught mid-fade.
  - 9 page-widths had console errors (`ERR_EMPTY_RESPONSE`), all on Studio community pages captured while the hydration check ran alongside. Re-captured on a quiet machine: 70/72 identical to Stage 3 and 0 console errors.
  - Against the original: 514 identical, the rest in the categories explained in Stages 2–3.
- **Performance** (cold loads, median of 3; ms):

  | Page | Phone FCP | Phone LCP | Phone TBTall | Desktop LCP |
  |---|---|---|---|---|
  | `/signin` | 4488 → 764 | 8288 → 5692 | 2930 → 2337 | 748 → 440 |
  | `/community` | 3444 → 1108 | 7208 → 5656 | 2460 → 2231 | 840 → 488 |
  | `/space` (venue) | 3652 → 728 | 5136 → 3520 | 1102 → 905 | 1072 → 724 |
  | `/studio` (photographer), re-run | 4444 → 728 | 6508 → 4744 | 2229 → 1336 | 656 → 328 |
  | `/console` (CEO), re-run | 3952 → 752 | 6672 → 4068 | 2072 → 1536 | 656 → 372 |
  | `/gallery` | 4040 → 1184 | 6056 → 6888 | 2061 → 1754 | 784 → 1256 |

  - On the browser-rendered screens, the earlier FCP is the page's background texture; LCP is the measure that matters there.
  - JavaScript transferred is down 6–23% on these pages. React Router is gone, and each area's code is split per route.
  - `/gallery`'s LCP is slower: phone 6.1 → 6.9 s (a re-run gave 6.2 → 7.8 s), desktop 0.8 → 1.3 s. Hydration ends where it did in Stage 2. The photographs then wait for hydration before showing, because `Photo` fades them in from JavaScript (Stage 2 open item 4), and the delay depends on which photographs lead the gallery. Showing a server-rendered photograph as soon as it has loaded would remove it. That changes a shared component, so it awaits approval.

### Stage 4: behaviour changes, open items, not tested

- **Deliberate changes:**
  - Mis-cased addresses redirect to lowercase.
  - Email-link pages with a bad token show their error instead of "Confirming…" indefinitely.
  - The Vite entry and its tooling are gone. `npm run dev` and `npm run build` were already Next.js.
- **Open items for approval:**
  1. `/gallery` LCP: the photo reveal (see above).
  2. Rate limiting: the recommendation above (Stage 5).
  3. The three Stage 3 verification items above, before production approval.
  4. Unknown addresses still answer 200, as the single-page app did. Next.js could answer 404, which is better for search engines; not changed.
- **Not tested:**
  - An account whose home is `/`.
  - Real email links with valid tokens (the test API prints emails to its console). The pages and their API calls are unchanged.
  - Vercel's runtime (Stage 5).

## Gallery photographs shown on download (Stage 4 open item 1, user-approved 2026-12-10)

- **The problem:** `Photo` holds each image at opacity 0 and fades it in once React has seen it load. In `/gallery`'s server-rendered HTML the photographs download early but stayed hidden until hydration.
- **The fix,** gallery-only, with `Photo` untouched (`app/(public)/gallery/photo-reveal.ts`, inlined after the gallery's markup):
  - A Photo image inside `<main>` that has finished downloading gets opacity 1, so Photo's own 300 ms fade plays the moment the file arrives.
  - Once the page is interactive, Photo has marked those images loaded, and the script removes its inline opacity.
  - No other page carries it, and no dimensions, crops or other animations change.
- **Verified** (throttled phone, CPU 4×):
  - The first photograph is visible at 1.8 s, and 6 are visible before hydration at 5.1 s. The original showed its first at 8.0 s.
  - Phone LCP 6440 → 5852 ms, now faster than the original. Before the fix it was 6888/7776 ms.
  - Desktop LCP 1244 → 1320 ms, within noise; the page hydrates within 0.5 s and the photographs' downloads decide it.
  - No inline styles left after hydration, and no downloaded photo left hidden.
  - Hydration in 4 modes: 0 errors. Capture at 390 px and 1440 px: identical (1440 px shows only the known full-page screenshot artifact). Flows F1 and F2 identical.

## Stage 5 — cleanup and deployment configuration (local; nothing deployed)

### Changes

- **Removed:**
  - `vercel.json`: the Vite site's settings (`outputDirectory: client/dist`, SPA rewrite to `/index.html`). Its redirects and headers live in `client/next.config.mjs`.
  - `middleware.ts`: the Vercel Edge Middleware for link previews. Next.js serves each page's metadata to every reader.
  - `scripts/generate-sitemap.mjs` and the `sitemap` step of `npm run build`. `client/src/app/sitemap.ts` replaces them.
- **Added `client/vercel.json`** for a Vercel project whose Root Directory is `client`: framework `nextjs`, with install and build run from the repository root (`cd .. && npm install`, `cd .. && npm run build`), so the npm workspaces and `@artinu/shared` are available.
- **Fixed `scripts/preflight.mjs`** (it runs before every build and dev start):
  - Its "dependencies installed" check looked for `node_modules/vite`, removed in Stage 4, so `npm run build` and `npm run dev` would have stopped. It checks `next` now.
  - Its `client/index.html` boot-script check had nothing left to check and is gone. `client/src/app/boot-shell.ts` guards that script at build time.
- **`tsconfig.edge.json`** checks `lib/` only. `lib/share-preview.ts` stays, because `scripts/image-urls-check.ts` uses it.
- **`.env.example`:**
  - The client's variables are listed under `NEXT_PUBLIC_*`; the `VITE_*` names still work, mapped in `client/next.config.mjs`.
  - The middleware's `SHARE_PREVIEW_API` is replaced by the sitemap's optional `SITEMAP_API`.

### Verification

- **`npm run build`** (exactly Vercel's build command): preflight, the typecheck of shared, server, client and edge, and `next build --webpack` with 111 pages all pass.
- **Smoke tests on the production build:**
  - `routes-check`: 0 problems (87 addresses, headers, `robots.txt`, sitemap, previews).
  - Gallery checks: listed above.

### Environment variables (Vercel project)

| Variable | Where | Required | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` (or the existing `VITE_API_URL`) | build | yes | Absolute API URL, e.g. `https://artinu-v1.onrender.com/api`. Also used by the server's data requests. |
| `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` (or the `VITE_*` names) | build | no | Map tiles. Blank uses OpenStreetMap. |
| `SITEMAP_API` | server | no | Defaults to the live API on Vercel. |

- No server secret is read by the client build: `next.config.mjs` takes only `VITE_*` and `NEXT_PUBLIC_*` keys.

### Making it live (each step needs the user's approval)

1. Push `migration/nextjs` to GitHub and open a pull request. Nothing has been pushed.
2. In the Vercel project, under Settings → General, set the Root Directory to `client` and the Framework Preset to Next.js. Leave "Include files outside the Root Directory" on.
3. Check that the environment variables above are set. The existing `VITE_API_URL` is enough.
4. Deploy the branch as a Preview first.
5. On the Preview, verify the open items:
   - the three community items (entering a weekly theme, Nearby, feed infinite scroll);
   - real email links (verify, reset, change);
   - share previews of a photograph's page from WhatsApp/X/LinkedIn;
   - `sitemap.xml` and `robots.txt`;
   - sign-in for each role;
   - API 429s in Render's logs while crawlers visit.
6. Merge to `main` and promote to Production.
7. To roll back, use Vercel's Instant Rollback to the last Vite deployment. It serves that deployment's existing build, with no rebuild and no settings change. Rebuilding the Vite site later would need the old Root Directory (repo root) and framework settings, so note them before step 2.
