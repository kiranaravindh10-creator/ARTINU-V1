# ARTINU: Final pre-deployment report

**Date:** 5 November 2026
**Branch:** `feature/community-spaces`
**Status:** not pushed, merged or deployed. Production was not touched.

This report covers the combined build:
- the community feed, discovery, Explore map and ARTINU in Spaces;
- the redesigned sign-in page and its Sign-in Page Manager;
- the community inside the Photographer Studio.

## 1. Verdict

The combined build passed every automated check on this machine (§3). It can be deployed once you approve, provided that **migration 020 is applied before the code goes live**.

It has **not** been deployed. Everything here ran locally, either against in-memory APIs or against a PGlite copy of the production backup.

Before deploying, someone needs to:

1. Approve and run the production steps in §9: back up, apply 020 and 021, deploy, verify.
2. Check production for demo accounts (§5.6). I could not read production.
3. Accept or schedule the open items in §8.

## 2. Fixed in this audit

| Item | Change | Files |
|---|---|---|
| Remember me | The checkbox now works (details below). Before, it was decoration and the token was always kept. | `client/src/lib/api.ts`, `contexts/AuthContext.tsx`, `features/auth/pages/SignInPage.tsx`, `VerifyOtpPage.tsx`, `lib/support-session.ts`, `components/layout/AppErrorBoundary.tsx`, `features/public/pages/LegalPage.tsx` |
| e2e timezone failure | The test now uses UTC calendar dates (details below). | `scripts/e2e-check.mjs` |
| Rollback procedures | New down-scripts for both migrations, validated (§4). | `database/rollbacks/020_community_spaces_down.sql`, `database/rollbacks/021_signin_page_down.sql` |

**How Remember me works now**
- **Ticked (the default):** the token goes to localStorage, so you stay signed in after closing the browser. This was the old behaviour.
- **Unticked:** the token goes to sessionStorage. It survives a reload and ends when the browser closes.
- **Reading and signing out:** reads check both stores. Signing out, and the error screen's "reset", clear both.
- **Re-issued sessions:** a password change or email verification keeps the token where it already is. A session-only sign-in never quietly becomes a remembered one.
- **Assist User:** when a support session ends, the administrator's own token goes back to the store it came from.
- **One-time-code (OTP) step:** it receives the choice too. Only phone sign-in issues a code, and the page shows that option as "coming soon", so this path is wired but cannot be reached in the UI today.
- **Privacy page:** its storage notice now describes both stores.
- **What it does not change:** a token is valid for 7 days (`JWT_EXPIRES_IN`) either way. Unticking controls where the browser keeps the token, not how long the server accepts it.

**The e2e failure**
- `weekdayOffset()` built local midnight but sent the date as UTC.
- In IST, local midnight is still the previous day in UTC. A Monday booking went out as a Sunday, and the server refused it in about one run in three.
- The server was right and is unchanged.

## 3. Verification (final tree)

| Check | Result |
|---|---|
| API acceptance suites: 8, each on its own fresh in-memory API | **712/712**: console 324, community 116, sign-in page 68, e2e 53, read-only mode 46, branches 41, metadata 35, welcome email 29 |
| e2e repeated 6 times in IST | **6/6 runs**, 53/53 each. The date helper also gives no Sundays in Asia/Kolkata, UTC, America/Los_Angeles or Pacific/Kiritimati |
| Remember me, in the browser (new) | **13/13** |
| Platform walk-through: Studio rail, community, Console, roles | **41/41** |
| Sign-in Page Manager walk-through | **29/29** |
| Sign-in page composition at 7 screen sizes | **33/33** |
| Auth walk-through: sign-in per role, registration, password reset | **18/18** |
| Migrations 020 + 021 in PGlite, fresh schema and production copy | **42/42**. None of the 1,100 existing rows in 37 tables changed |
| Rollbacks 020 + 021 in PGlite, production copy, both orders | **12/12**. Schema and all 1,100 rows identical after rollback |
| Typecheck, server and client | pass |
| Production build | pass. Entry chunk 377.52 kB (106.03 kB gzip); `main` is 364.55 kB |

## 4. Database review: migrations 020 and 021

Nothing was run against production. Every database check ran in PGlite.

**Order and dependencies**
- Both follow 016–019, which were applied to production on 31 October.
- 020 depends only on base tables: `artworks`, `users`, `cafes`, `spaces`, `orders`.
- 021 depends only on `artworks` and `users`.
- Neither uses anything from 016–019, and neither depends on the other.
- Each runs in one transaction and is safe to re-run: it uses `if not exists`, `on conflict do nothing` and `where not exists`, and the re-run check passes. Each ends with a read-only checklist.
- **020 must come before the code.** The community pages, the Explore map, Appreciate and the Studio map pin all need its tables and the new `artworks` columns.
- 021 can go before or after the code. Without it, the API shows gallery photographs on the sign-in page.

**What they add**
- **020:**
  - 7 tables: `artwork_appreciations`, `artwork_comments`, `locations`, `location_installations`, `community_themes`, `theme_submissions`, `profile_visits`.
  - Two nullable columns on `artworks`, `latitude` and `longitude`, with a both-or-neither check and an index.
  - Row level security on every new table.
  - Seed data: one location (Nib & Nosh Cafe, verified details, linked to its existing café card and space) and six themes as drafts. No installation records are invented.
- **021:** `signin_slides` and `signin_page_settings`, with row level security on. Both start empty.

**Existing records**
- Neither migration contains an `update` or `delete` on existing tables.
- On the production backup, none of the 1,100 rows changed. That backup predates 31 October, so rows created since are not in the copy. The migrations still only add objects.

**Rollback**
- **Preferred: roll back the code and leave the schema.** Both migrations only add things, and the previous build (`main`, `c313732`) ignores the new tables and columns.
- **If the schema itself must go:** use the new scripts in `database/rollbacks/`. Each runs in one transaction, is safe to re-run, and ends with a checklist.
- 020's rollback **deletes community data** created after deploy: appreciations, comments, locations, installations, themes, visits and photo coordinates. Back up first, and never run it while code that needs 020 is live.
- Tested in PGlite with rows already written to the new tables:
  - schema and data return exactly to the original in either order;
  - both rollbacks re-run harmlessly;
  - 020 and 021 re-apply cleanly afterwards.

**Production status**
- One read-only catalog query on 5 November found neither 020 nor 021 in production.
- A second confirmation was blocked by my tool's safety rules, so the state has not been re-checked since. Step 0 of §9 re-checks it.

## 5. Security review

**5.1 Roles, enforced server-side**
- Every Console route requires a staff module, and each new feature also requires its own permission. The new routers are mounted before the `/admin` catch-all, so their own guards apply.
- **CEO:** every permission.
- **Manager:** `locations.manage`, `installations.manage`, `community.manage`, `community.moderate`, `signin.slides`. Not `locations.delete`, `community.insights` or `signin.settings`.
- **Photographer:** no admin permission.
- The suites test denials directly: 16 refusal checks in the community suite and 7 in the sign-in page suite. The console suite (324 checks) covers the existing role matrix.
- The Console menu shows only the items a role is allowed to use.

**5.2 Anonymous appreciation**
- Duplicates are blocked in the database by unique indexes: one per account and one per browser.
- The browser's visitor ID is a random UUID. It is stored only as a keyed hash (HMAC with `JWT_SECRET`), and so is the network address.
- There are daily caps per network and per photograph per network, plus per-minute burst limits per identity and per network.
- Unpublished photographs cannot be appreciated.
- **Limits:**
  - burst windows live in server memory, so each instance has its own and a restart resets them;
  - people sharing a network (an office, a mobile carrier) share its daily cap;
  - clearing browser storage gives a new visitor ID, still bounded by the network cap.
- This is acceptable for an appreciation count, but the count is not a vote.

**5.3 Supabase row level security**
- RLS is on for all 9 new tables (the migration checklists confirm it) and there are no policies. The public and signed-in Supabase keys can read or write nothing in them.
- The API uses the service-role key on the server.
- The browser never talks to Supabase directly; the client has no Supabase SDK.

**5.4 Public versus private photographs**
- Only approved photographs reach the feed, discovery, the map, Spaces and the sign-in carousel.
- An unpublished photograph:
  - never appears in the feed;
  - is "not found" (404) if opened publicly;
  - cannot be appreciated or installed.
- These checks ran; none were skipped.
- The Sign-in Page Manager cannot add, activate or use as background a photograph that is not approved.

**5.5 Sign-in page management**
- On the server, every route requires the `content` module, then:
  - `signin.slides` to list, add, reorder, edit and remove slides;
  - `signin.settings` to save the background and timing;
  - either permission to read the settings.
- CEO: everything. Manager: slides, and can view the settings but not save them.
- The IT team has the content module but neither permission. It gets a 403 and does not see the menu item.
- Every change is written to the audit log (`signin.*` actions).

**5.6 Demo credentials in production**
- **Protections confirmed in code:**
  - Seeding refuses any database except the in-memory one unless `--allow-remote` is passed.
  - Seeding at boot declines for a real database even with `SEED_DEMO_DATA=true`.
  - Development login codes are not returned when `NODE_ENV=production`.
  - No demo credentials appear in the client source or the production bundle.
- **Not closed, and I could not check it:** the demo passwords are in the repository (`server/src/database/seed.ts`).
  - If production was ever seeded with `--allow-remote`, those accounts accept those passwords.
  - One seeded account is a real inbox with a fixed password (`FIXED_ARTIST_PASSWORDS`).
- **To check, read-only, in the Supabase SQL editor:**

```sql
select email, role, created_at
from users
where email in (
  'ceo@artinu.in', 'manager@artinu.in', 'accounts@artinu.in', 'it@artinu.in', 'fieldops@artinu.in',
  'photographer.demo@artinu.in', 'restaurant.demo@artinu.in', 'aditya.bose@artinu.in', 'devika.rao@artinu.in',
  'elias.moore@artinu.in', 'imran.sheikh@artinu.in', 'kabir.singh@artinu.in', 'karan.kulkarni@artinu.in',
  'lena.fischer@artinu.in', 'marco.rossi@artinu.in', 'meera.iyer@artinu.in', 'nisha.gupta@artinu.in',
  'rohit.verma@artinu.in', 'sara.ahmed@artinu.in', 'sneha.prabhu@artinu.in', 'tara.dsouza@artinu.in',
  'yuki.tanaka@artinu.in'
)
order by email;
```

- Add the real inbox from `FIXED_ARTIST_PASSWORDS` to that list.
- A match is not proof that the account uses the demo password; a real staff member may own that address. For any match, try one sign-in with the seed password. If it works, change the password or remove the account.

## 6. Messages, collections and notices for featured photographs

| Feature | State | Detail |
|---|---|---|
| Messages | Not built | The community menu shows "Messages", disabled, with "not available yet". It is not a broken link. There is no API or table behind it. |
| Collections | Partial | "Collections" is the visitor's saved photographs, the same list as the wishlist. There are no named or multiple collections. |
| Notices for featured photographs | Partial | A photographer added to Featured Photographers is notified ("You are a featured ARTINU photographer"). Adding a **photograph** to a homepage featured collection notifies no one. |

None of these changed in this audit. Each would be new functionality, and the brief was to fix, not build.

## 7. Performance

- **Bundle size:** the entry chunk is 377.52 kB (106 kB gzip), 13 kB more than `main`. The extra comes from the sign-in carousel, the community link context and the Studio menu. The community pages, the Console and the Sign-in Page Manager load on demand.
- **Sign-in page:** it makes one extra request (`GET /api/signin-page`). If that fails, the page quietly falls back to built-in images, with no error message.
- **Network cap check:** each anonymous Appreciate loads every appreciation ever recorded from that network (by an indexed hash), then keeps the last 24 hours in Node. This is fine at today's volume. It should move to a SQL time filter if appreciations grow into the tens of thousands per network.

## 8. Remaining issues

**Needs you, at deploy**
1. Apply 020 (and 021) before the code goes live (§9). Without 020, the community pages, the Explore map, Appreciate and the Studio map pin fail.
2. Run the demo-account check in production (§5.6). It is not verified.
3. Confirm that 020 and 021 are still absent just before applying them. My second check was blocked.

**Known limitations, not blockers**

4. Messages are not built, collections are a single list, and featuring a photograph sends no notice (§6).
5. Real data is still needed:
   - the Nib & Nosh logo;
   - real installation records (none were invented);
   - photographer titles and stories for 15 SHC/SPU photographs;
   - the 14-record orientation repair, which has not been run (from earlier work).
6. Anonymous appreciation limits are per server instance and shared per network (§5.2).
7. Remember me:
   - unticked still issues a 7-day token;
   - the OTP path is wired but cannot be reached in the UI (§2).
8. Signed-in Console flows have not been tested on the live site since the 31 October release.
9. The browser walk-throughs, the migration check and the rollback check are scripts in my session folder, not in the repository. Others cannot re-run them until they are added under `scripts/`.
10. Housekeeping:
    - `docs/audits/` holds earlier JSON audit files, left untracked and out of the commit;
    - a stray empty folder `C:\c\` from an earlier test run is still on the machine for you to delete.

## 9. Deployment runbook (every step needs your approval)

0. **Re-check production, read-only.** Every column should read `false`. Don't use the migrations' own checklists for this: they query the new tables directly and error when the tables are absent.

   ```sql
   begin transaction read only;
   select
     to_regclass('public.locations') is not null              as m020_locations,
     to_regclass('public.artwork_appreciations') is not null  as m020_appreciations,
     to_regclass('public.location_installations') is not null as m020_installations,
     exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'artworks'
               and column_name = 'latitude')                  as m020_artwork_coordinates,
     to_regclass('public.signin_slides') is not null          as m021_slides,
     to_regclass('public.signin_page_settings') is not null   as m021_settings;
   rollback;
   ```
1. **Back up production** with a fresh `pg_dump`.
2. **Apply `020_community_spaces.sql`** in the Supabase SQL editor. Its checklist should read all `true` (15 rows).
3. **Apply `021_signin_page.sql`.** Its checklist should read all `true`.
4. **Merge and push** `feature/community-spaces` into `main`, which deploys to Render and Vercel.
5. **Optional: backfill coordinates.** Run `npm run backfill:coordinates --workspace server` first as a dry run; it prints the plan. Add `-- --execute` to write. This writes to live data.
6. **Verify live:**
   - the sign-in page;
   - Remember me, both ways;
   - the community and the Explore map;
   - the Studio menu;
   - Console → Sign-in Page Manager, as the CEO and as a manager.

**If something goes wrong:** redeploy `main` at `c313732` and leave the schema in place. Run the rollback scripts only if the schema itself must go, and only after a backup.

## 10. Git state

- **Branch `feature/community-spaces`:** the 8 community commits `b849ac0`…`ae53bd7` are untouched. On top is **one local checkpoint commit** holding the combined work, including this report.
- **`stash@{0}`:** the original sign-in work from `feature/auth-redesign` is kept as a backup.
- **`feature/auth-redesign`** equals `main` (`c313732`).
- **Nothing pushed, merged or deployed.**
