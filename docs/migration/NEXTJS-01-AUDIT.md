# Next.js migration — Phase 1 audit and baseline status

Written 2026-12-09, before any migration work. Nothing has been changed: no branch, no
packages, no files moved. The source of truth is the current working tree of
`feature/community-spaces` (`a2d9d60` plus the uncommitted Release 1 and Release 2 changes).

## 1. Current architecture

| Part | Technology | Where it runs |
|---|---|---|
| Website (`client/`) | React 19.0, **Vite 6** (bundler and dev server), React Router 7 (`createBrowserRouter`), Tailwind CSS 4 (`@tailwindcss/vite`), TypeScript 5.7 | Vercel, as a static build (`client/dist`, `framework: null`) |
| API (`server/`) | Node.js, Express 4, TypeScript (run with `tsx`) | Render (`artinu-v1.onrender.com`) |
| Shared code (`shared/`) | TypeScript source: types, Zod schemas, roles and permissions | Imported by both |
| Database and files | Supabase (Postgres, storage); an in-memory store for local testing | Supabase |
| Repository | npm workspaces (`shared`, `server`, `client`), Node >= 20.11 | — |

The website is a single-page app: `index.html` loads one script, React Router renders every
page in the browser, and every page lazy-loads with `React.lazy`.

## 2. Route inventory

There are **104 routes that render a page**, including the catch-all "not found" page
(89 distinct page modules), plus 5 layout routes and 4 redirects. Access shown is the client-side guard; the API
enforces the same permissions on every request.

### Public site (16 pages)

| Path | Page module | Access |
|---|---|---|
| `/` | `public/pages/HomePage` | Public |
| `/spaces` | `public/pages/SpacesPage` | Public |
| `/gallery` | `public/pages/GalleryPage` | Public |
| `/gallery/:artworkId` | `public/pages/ArtworkDetailPage` | Public |
| `/artists` | `public/pages/ArtistsPage` | Public |
| `/artists/:slug` | `public/pages/ArtistProfilePage` | Public |
| `/about` | `public/pages/AboutPage` | Public |
| `/lets-talk` | `public/pages/LetsTalkPage` | Public |
| `/join` | `public/pages/JoinPage` | Public |
| `/join/apply` | `public/pages/ApplyPage` | Public |
| `/join/submitted` | `public/pages/ApplicationSubmittedPage` | Public |
| `/in-spaces` | `public/pages/ArtinuInSpacesPage` | Public |
| `/in-spaces/:slug` | `public/pages/SpaceLocationPage` | Public |
| `/legal/:document` | `public/pages/LegalPage` | Public |
| `/help` | `public/pages/HelpPage` | Public |
| `/*` | `public/pages/NotFoundPage` | Public |

### Sign-in and account (10 pages, 1 redirect)

| Path | Page module | Access |
|---|---|---|
| `/verify-email` | `auth/pages/VerifyEmailPage` | Public |
| `/reset-password` | `auth/pages/ResetPasswordPage` | Public |
| `/confirm-email-change` | `auth/pages/ConfirmEmailChangePage` | Public |
| `/signin` | `auth/pages/SignInPage` | Signed out only |
| `/signin/verify` | `auth/pages/VerifyOtpPage` | Signed out only |
| `/forgot-password` | `auth/pages/ForgotPasswordPage` | Signed out only |
| `/register` | redirect to `/register/artist` | Signed out only |
| `/register/artist` | `auth/pages/ArtistRegisterPage` | Signed out only |
| `/register/artphiles` | `auth/pages/ArtPhilesRegisterPage` | Signed out only |
| `/register/space` | `auth/pages/SpaceRegisterPage` | Signed out only |
| `/account/password` | `auth/pages/ChangePasswordPage` | Signed in (any role) |

### Community (9 pages, 1 redirect)

| Path | Page module | Access |
|---|---|---|
| `/community` | `community/pages/CommunityFeedPage` | Public |
| `/community/discover` | `community/pages/DiscoverPage` | Public |
| `/community/explore` | `community/pages/ExploreMapPage` | Public |
| `/community/spaces` | `community/pages/CommunitySpacesPage` | Public |
| `/community/themes` | `community/pages/ThemesPage` | Public |
| `/community/themes/:slug` | `community/pages/ThemeDetailPage` | Public |
| `/community/saved` | `community/pages/SavedPage` | Public |
| `/community/activity` | `community/pages/ActivityPage` | Public |
| `/community/p/:artworkId` | `community/pages/CommunityPostPage` | Public |
| `/community/*` | redirect to `/community` | Public |

### Studio (19 pages, 1 redirect)

| Path | Page module | Access |
|---|---|---|
| `/studio` | `artist/pages/ArtistWorkspacePage` | Signed in:  |
| `/studio/upload` | `artist/pages/ArtistUploadPage` | Signed in:  |
| `/studio/submissions` | `artist/pages/ArtistSubmissionsPage` | Signed in:  |
| `/studio/portfolio` | `artist/pages/ArtistPortfolioPage` | Signed in:  |
| `/studio/recently-deleted` | `artist/pages/ArtistRecentlyDeletedPage` | Signed in:  |
| `/studio/installations` | `artist/pages/ArtistInstallationsPage` | Signed in:  |
| `/studio/insights` | `artist/pages/ArtistInsightsPage` | Signed in:  |
| `/studio/notifications` | `shared/pages/NotificationsPage` | Signed in:  |
| `/studio/profile` | `shared/pages/ProfilePage` | Signed in:  |
| `/studio/settings` | `shared/pages/ProfilePage` | Signed in:  |
| `/studio/community` | `community/pages/CommunityFeedPage` | Signed in:  |
| `/studio/community/discover` | `community/pages/DiscoverPage` | Signed in:  |
| `/studio/community/explore` | `community/pages/ExploreMapPage` | Signed in:  |
| `/studio/community/spaces` | `community/pages/CommunitySpacesPage` | Signed in:  |
| `/studio/community/themes` | `community/pages/ThemesPage` | Signed in:  |
| `/studio/community/themes/:slug` | `community/pages/ThemeDetailPage` | Signed in:  |
| `/studio/community/saved` | `community/pages/SavedPage` | Signed in:  |
| `/studio/community/activity` | `community/pages/ActivityPage` | Signed in:  |
| `/studio/community/p/:artworkId` | `community/pages/CommunityPostPage` | Signed in:  |
| `/studio/community/*` | redirect to `/studio/community` | Signed in:  |

### Space (14 pages)

| Path | Page module | Access |
|---|---|---|
| `/space` | `space/pages/SpaceDashboardPage` | Signed in:  |
| `/space/register-space` | `space/pages/RegisterSpacePage` | Signed in:  |
| `/space/collections` | `space/pages/CollectionsPage` | Signed in:  |
| `/space/wishlist` | `space/pages/WishlistPage` | Signed in:  |
| `/space/cart` | `space/pages/CartPage` | Signed in:  |
| `/space/checkout` | `space/pages/CheckoutPage` | Signed in:  |
| `/space/payment/:paymentId` | `space/pages/PaymentPage` | Signed in:  |
| `/space/orders` | `space/pages/OrdersPage` | Signed in:  |
| `/space/orders/:orderId` | `space/pages/OrderTrackingPage` | Signed in:  |
| `/space/rotation` | `space/pages/RotationPage` | Signed in:  |
| `/space/invoices` | `space/pages/InvoicesPage` | Signed in:  |
| `/space/support` | `space/pages/SupportPage` | Signed in:  |
| `/space/notifications` | `shared/pages/NotificationsPage` | Signed in:  |
| `/space/profile` | `shared/pages/ProfilePage` | Signed in:  |

### Console (36 pages, 1 redirect)

| Path | Page module | Access |
|---|---|---|
| `/console` | `console/pages/ConsoleOverviewPage` | Staff |
| `/console/orders` | `console/pages/ConsoleOrdersPage` | Staff, module orders |
| `/console/orders/:orderId` | `console/pages/ConsoleOrderDetailPage` | Staff, module [orders, finance] |
| `/console/moderation` | `console/pages/ConsoleModerationPage` | Staff, module moderation |
| `/console/artists` | `console/pages/ConsoleArtistsPage` | Staff, module artists |
| `/console/artists/featured` | `console/pages/ConsoleFeaturedArtistsPage` | Staff, module artists |
| `/console/artists/applications` | `console/pages/ConsoleApplicationsPage` | Staff, module artists |
| `/console/artists/:artistId/moderation` | `console/pages/ConsoleModerationCasePage` | Staff, module artists |
| `/console/spaces` | `console/pages/ConsoleSpacesPage` | Staff, module spaces |
| `/console/spaces/consultations` | `console/pages/ConsoleConsultationsPage` | Staff, module spaces |
| `/console/printing` | `console/pages/ConsolePrintingPage` | Staff, module printing |
| `/console/payments` | `console/pages/ConsolePaymentsPage` | Staff, module payments |
| `/console/expenses` | `console/pages/ConsoleExpensesPage` | Staff, module expenses |
| `/console/expenses/approvals` | `console/pages/ConsoleExpenseApprovalsPage` | Staff, module expenses |
| `/console/finance` | `console/pages/ConsoleFinancePage` | Staff, module finance |
| `/console/finance/transactions` | `console/pages/ConsoleTransactionsPage` | Staff, module finance |
| `/console/finance/invoices` | `console/pages/ConsoleInvoicesPage` | Staff, module finance |
| `/console/accounts` | redirect to `/console/finance` | Staff, module accounts |
| `/console/reports` | `console/pages/ConsoleReportsPage` | Staff, module reports |
| `/console/users` | `console/pages/ConsoleUsersPage` | Staff, module users |
| `/console/users/employees` | `console/pages/ConsoleEmployeesPage` | Staff, module users |
| `/console/users/audit` | `console/pages/ConsoleAuditPage` | Staff, module users |
| `/console/users/:userId` | `console/pages/ConsoleUserDetailPage` | Staff, module users |
| `/console/frames` | `console/pages/ConsoleFramesPage` | Staff, module printing |
| `/console/send-notifications` | `console/pages/ConsoleAnnouncementsPage` | Staff, module announcements |
| `/console/content` | `console/pages/ConsoleContentPage` | Staff, module content |
| `/console/content/manager` | `console/pages/ConsoleContentManagerPage` | Staff, module content |
| `/console/content/sign-in-page` | `console/pages/ConsoleSigninPage` | Staff, module content |
| `/console/content/announcements` | `console/pages/ConsoleAnnouncementsPage` | Staff, module content |
| `/console/locations` | `console/pages/ConsoleLocationsPage` | Staff, module locations |
| `/console/installations` | `console/pages/ConsoleInstallationsPage` | Staff, module locations |
| `/console/community` | `console/pages/ConsoleCommunityPage` | Staff, module community |
| `/console/community/insights` | `console/pages/ConsoleCommunityInsightsPage` | Staff, module community, permission community.insights |
| `/console/system` | `console/pages/ConsoleSystemPage` | Staff, module system |
| `/console/system/mail` | `console/pages/ConsoleMailPage` | Staff, module system |
| `/console/notifications` | `shared/pages/NotificationsPage` | Staff |
| `/console/profile` | `shared/pages/ProfilePage` | Staff |

## 3. Code, styles and state

- **Size:** 208 TypeScript files, about 54,800 lines.
  - `features/` holds `public`, `auth`, `artist` (Studio), `space`, `console`, `community` and `shared`.
  - `components/` holds `ui` (Radix-based), `layout`, `charts`, `motion`, `seo`, `support` and `assistant`.
- **Styles:**
  - Tailwind CSS 4, with one `styles/globals.css` that holds the design tokens, custom variants and `tw-animate-css`.
  - Fonts are self-hosted with `@fontsource` (Playfair Display, Inter Variable).
  - No CSS modules.
- **State:**
  - TanStack Query 5 for server data, with a persisted cache (`lib/persistedCache.ts`).
  - `AuthContext` for the session, and `ContentSSEProvider` for live content updates over Server-Sent Events.
  - Component state otherwise. There is no Redux or Zustand.
- **Forms:** react-hook-form with Zod schemas from `@artinu/shared`.
- **Error and loading states:**
  - `RouteError` is the error element of each area, and `RouteFallback` shows while a page loads.
  - `BootSplash` shows while the session is restored.
  - `ErrorState` and `EmptyState` are shared components, and `NotFoundPage` is the catch-all.

## 4. Authentication and access

- The Express API issues a JWT.
- The website keeps it in `localStorage` ("Remember me") or `sessionStorage` (`lib/api.ts`), and axios sends it as a `Bearer` header. There are no session cookies.
- **Client-side guards:**
  - `ProtectedRoute` checks roles and `GuestOnlyRoute` keeps signed-in users off guest pages.
  - `ModuleRoute` checks Console modules and `PermissionRoute` checks single permissions.
  - These only shape the interface. The API checks every permission itself: 32/32 in the server-side matrix, 712/712 in the API suites.

**Constraint this places on Next.js.** Server Components and Next.js middleware run on the
server and cannot read a token stored in the browser.
- Protected pages (Studio, Space, Console, account) therefore cannot be server-rendered or protected in Next.js middleware without moving the session into cookies. That is a change to authentication, which the migration brief rules out.
- So these pages stay client-rendered behind the existing guards, and the API remains the real enforcement point.
- Public pages can be server-rendered, which is where Next.js brings a real benefit: faster first paint and complete metadata for search engines and link previews.

## 5. API, data and files

- All data comes from the Express API through axios and TanStack Query. The website never talks to the database directly.
- In production, CORS allows only `CLIENT_URL`. A Next.js site on the same Vercel domain keeps that origin, so the API needs no change.
- Uploads go to the API as base64 JSON, and the API stores them in Supabase.
- Images are served from Supabase and Unsplash, with resized variants (`lib/images.ts`, `lib/imageOptimization.ts`).
- Live updates use `EventSource` on `/api/events/content`. In development, the Vite proxy forwards `/api` and `/uploads` to the API.

## 6. Environment variables (website)

| Today | Used for | Next.js equivalent |
|---|---|---|
| `VITE_API_URL` | API base URL | `NEXT_PUBLIC_API_URL` |
| `VITE_MAP_TILE_URL`, `VITE_MAP_ATTRIBUTION` | Map tiles | `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` |
| `%VITE_SUPABASE_URL%` in `index.html` | Preconnect hint | `NEXT_PUBLIC_SUPABASE_URL` |
| `import.meta.env.DEV` | Development checks | `process.env.NODE_ENV` |

All of these are public values. No secret reaches the website today, and none will after the
migration. Vite reads them from the repo-root `.env` (`envDir`), so Next.js needs the same
setup.

## 7. Libraries and Next.js compatibility

| Library | Next.js status | Action |
|---|---|---|
| React 19 | Supported | Keep |
| React Router 7 | Replaced by the App Router | Used in **98 files**: about 250 links, 50 `useNavigate`, 26 `useSearchParams`, 22 `useParams`, 21 `useLocation`, 17 `NavLink`, 14 `Outlet`, 13 `Navigate`, 4 `useMatch`. Move to `next/link`, `next/navigation` and layouts in stages. |
| react-helmet-async (5 files, 14 pages) | Not usable for server-rendered metadata | Next.js Metadata API (`generateMetadata`) on public pages; React 19's native `<title>`/`<meta>` on client pages |
| Leaflet | Browser-only | Load with `next/dynamic` and `ssr: false` |
| Radix UI, framer-motion, sonner, dnd-kit, react-hook-form, qrcode | Need the browser | Client components (`'use client'`) |
| TanStack Query 5, axios | Supported | Provider in a client root; persisted cache kept |
| `@fontsource` | Supported | Keep the CSS imports, so text renders exactly as today (`next/font` would change font loading) |
| Tailwind CSS 4 | Supported | `@tailwindcss/vite` → `@tailwindcss/postcss`; same CSS output |
| `@artinu/shared` (TypeScript source) | Needs compiling | `transpilePackages` in `next.config` |
| firebase | Not imported anywhere in `client/` or `shared/` | Flag; not removed without a decision |

Other things that only exist because of Vite:
- `vite.config.ts` has a hand-tuned `manualChunks` setup; Next.js splits code by route itself.
- The dev proxy becomes Next.js `rewrites`.
- `import.meta.env` becomes `process.env.NEXT_PUBLIC_*`.
- The `index.html` head moves to the root layout: favicons, manifest, theme colour, preconnects.

## 8. SEO, link previews and deployment

- **Metadata:**
  - Each page sets its title and meta tags through `MetaTags`/`EntityMeta`, with structured data from `components/seo/entityClaim.ts`.
  - `main.tsx` clears the bootstrap meta tags when the app mounts.
- **Link previews:** a Vercel Edge Middleware (`middleware.ts` at the repo root, with `lib/share-preview.ts`) serves preview HTML to bots for `/gallery/:id`. In a Next.js deployment, a root `middleware.ts` *is* Next.js middleware, so this has to be ported. Server-rendered `generateMetadata` on `/gallery/[artworkId]` would replace it and give real tags to every crawler.
- **Sitemap:** generated at build time from the production API (read-only) into `client/dist/sitemap.xml`. `robots.txt` is in `client/public`.
- **`vercel.json` today:** `framework: null`, output `client/dist`, a SPA rewrite to `/index.html`, 5 redirects, security headers, and immutable caching for `/assets`.
- **`vercel.json` for Next.js:** framework `nextjs`. The SPA rewrite goes; the redirects and headers stay.
- **The API on Render:** unchanged.

## 9. Baseline status (current working tree)

| Check | Result |
|---|---|
| Typecheck (shared, server, client, edge middleware) | Pass |
| Production build | Pass. Entry JS 378.79 kB (106.23 kB gzip); CSS 146.43 kB (24.14 kB gzip) |
| Lint | No linter is configured (there is no ESLint config) |
| Front-end unit tests | None exist |
| API suites | 712/712 across 8 suites |
| Responsive, 108 pages × 8 widths (320–1440) | 0 sideways scroll, 0 clipped or overflowing text |
| Roles (CEO, Manager, Photographer) | Browser walk-throughs pass. Server permission matrix 32/32 |

Still to capture before migrating, on the exact starting commit:
- Full-page screenshots and element-box fingerprints of every route at 320, 360, 375, 390, 768, 1024, 1440 and 1920px, for each role. These are the pixel-level reference for the visual regression comparison.
- Performance: Lighthouse on the main public pages (LCP, CLS, TBT; mobile and desktop) and bundle size per route.
- Console errors and failed network requests on every page.
- API requests made during the key workflows.

## 10. Proposed approach

This is the staged path from the Next.js guide for migrating from Vite. It runs on a dedicated
branch, and each stage is verified against the baseline before the next one starts.

1. **Next.js shell.**
   - Next.js (latest stable) with the App Router in `client/`.
   - The root layout reproduces the `index.html` head and loads `globals.css`.
   - The existing app is mounted by a client-only catch-all route, so React Router still drives navigation. The site should be pixel-identical.
   - This stage proves the build, env, Tailwind, fonts and Vercel setup.
2. **Public site as native pages.**
   - The 14 public pages and the auth pages become App Router pages, server-rendered where they don't need the session.
   - `generateMetadata` replaces react-helmet and the edge middleware.
3. **Community** (10 pages that work signed out) as native pages.
4. **Studio, Space and Console.**
   - These become native routes with nested layouts, as client components behind the existing guards.
   - React Router is removed.
5. **Cleanup.** Remove the Vite config and dependencies, update docs and deployment config, then run the final full regression.

The API, database, authentication model and permissions stay unchanged throughout.

## 11. Decisions needed before migrating

1. **Starting point.** There are 32 uncommitted, verified files (Release 1 and 2) awaiting approval. Either commit them locally first and branch from that commit, or start from live `main`.
2. **Approach.** Either the staged path above, or converting all 104 routes at once.
