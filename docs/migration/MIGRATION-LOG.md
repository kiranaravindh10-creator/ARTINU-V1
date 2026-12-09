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

## Stage 1 — Next.js shell (verified, awaiting commit approval)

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

**Stage 1 status:** built and verified. Not committed; waiting for approval.
