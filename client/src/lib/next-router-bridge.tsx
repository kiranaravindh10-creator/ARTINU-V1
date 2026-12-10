'use client';

import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { createPath, Route, Router, Routes, useLocation, type Navigator, type To } from 'react-router-dom';
import { useHydrated } from '@/lib/hydration';

/*
  React Router, driven by Next.js, for the pages Next.js renders natively.

  ── Why this exists ─────────────────────────────────────────────────────────

  The public pages, and the navigation, footer and components they share with
  the rest of the site, are written against React Router: <Link>, <NavLink>,
  useNavigate, useLocation, useParams, useSearchParams. Stage 2 of the
  migration renders those pages as Next.js routes, on the server, without
  rewriting them. This component gives them a React Router context whose
  location comes from Next.js and whose navigation goes through the Next.js
  router, so:

    - a <Link> renders the same <a href>, and a click is a Next.js navigation,
      to a native page or to the single-page app, whichever owns the address;
    - <NavLink> marks the current page from the address Next.js is rendering,
      on the server as well;
    - useParams gets its values from the same patterns the app has always used.

  No React Router routing happens here: there is no route table, only a
  location and a navigator. Stage 4 replaces these components' imports with
  Next.js's own and removes this file.

  ── What the server cannot know ─────────────────────────────────────────────

  A statically rendered page has no query string or hash on the server, and no
  history state. Those are read from the address bar once hydration is over
  (until then the location matches what the server rendered), and kept current
  afterwards: popstate, this navigator's own changes, and every pathname Next.js
  moves to.

  ── Address twins (migration stage 3) ──────────────────────────────────────

  A few pages show something different for their query string from the very
  first paint: /artists?genre=street lists street photographers, and
  /community?tab=featured has the Featured tab selected. A statically built
  page cannot see the query string, so next.config.mjs rewrites those
  addresses to a twin of the page that can - /artists/genre/street (built
  per genre) or /community/_search (rendered per request) - and the twin
  passes the query string to RouteParams below. The address bar keeps the
  address the visitor asked for, but on the server Next.js reports the twin's
  path; visiblePath maps it back, so the frame and the page see the same
  address on the server as in the browser.
*/

/** The rewrite destinations in next.config.mjs, and the addresses they serve. */
const TWIN_PATHS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^\/artists\/genre\/[^/]+$/, '/artists'],
  [/^(\/.+)\/(?:_|%5F)search$/i, '$1'],
];

/** The address a visitor sees for a path Next.js reports; unchanged for every ordinary page. */
export function visiblePath(pathname: string): string {
  for (const [pattern, replacement] of TWIN_PATHS) {
    if (pattern.test(pathname)) return pathname.replace(pattern, replacement);
  }
  return pathname;
}

interface LiveLocation {
  pathname: string;
  search: string;
  hash: string;
  state: unknown;
  key: string;
}

let live: LiveLocation | null = null;
/** A navigation to another page that Next.js has not committed yet. */
let pending: Omit<LiveLocation, 'key'> | null = null;
const listeners = new Set<() => void>();

const createKey = () => Math.random().toString(36).slice(2, 10);

function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

const samePath = (a: string, b: string) => a === b || decoded(a) === decoded(b);

function readAddressBar(): LiveLocation {
  const { pathname, search, hash } = window.location;
  // React Router keeps navigation state at history.state.usr; so does this.
  const entry = window.history.state as { usr?: unknown; key?: string } | null;
  return { pathname, search, hash, state: entry?.usr ?? null, key: entry?.key ?? 'default' };
}

/** Re-reads the address bar and tells subscribers if anything changed. */
function refresh(): void {
  const next = readAddressBar();
  if (
    live &&
    live.pathname === next.pathname &&
    live.search === next.search &&
    live.hash === next.hash &&
    live.state === next.state &&
    live.key === next.key
  ) {
    return;
  }
  live = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): LiveLocation {
  if (!live) live = readAddressBar();
  return live;
}

/** On the server and during hydration: nothing beyond the pathname. */
const getServerSnapshot = (): LiveLocation | null => null;

function useNextNavigator(): Navigator {
  const router = useRouter();

  return React.useMemo<Navigator>(() => {
    function go(to: To, state: unknown, replace: boolean) {
      const url = new URL(typeof to === 'string' ? to : createPath(to), window.location.href);
      if (url.origin !== window.location.origin) {
        if (replace) window.location.replace(url.href);
        else window.location.assign(url.href);
        return;
      }
      const href = `${url.pathname}${url.search}${url.hash}`;

      if (url.pathname === window.location.pathname) {
        /*
          Same page, new query string or hash: there is no other page to
          render, so the address bar changes directly, as React Router's own
          history did. Next.js follows History API changes (it keeps its
          router state in step with pushState/replaceState), so its hooks see
          the new address too, without a request to the server.
        */
        const entry = { usr: state ?? null, key: createKey() };
        if (replace) window.history.replaceState(entry, '', href);
        else window.history.pushState(entry, '', href);
        refresh();
        return;
      }

      pending = { pathname: url.pathname, search: url.search, hash: url.hash, state: state ?? null };
      /*
        No scrolling from Next.js: the app has always decided that itself.
        React Router never moved the page on a navigation; the public frame's
        ScrollToTop (PublicLayout) takes every public page to the top, and the
        community and the dashboards keep the position they had (the browser
        clamps it to the new page's height). Next.js's own scroll to the top
        would change both - measured against the original in stage 3.
      */
      const options = { scroll: false };
      if (replace) router.replace(href, options);
      else router.push(href, options);
    }

    return {
      createHref: (to) => (typeof to === 'string' ? to : createPath(to)),
      go: (delta) => window.history.go(delta),
      push: (to, state) => go(to, state, false),
      replace: (to, state) => go(to, state, true),
    };
  }, [router]);
}

export function NextRouterBridge({ children }: { children: React.ReactNode }) {
  const pathname = visiblePath(usePathname() ?? '/');
  const navigator = useNextNavigator();
  const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const last = React.useRef<LiveLocation | null>(null);

  /*
    After Next.js commits a new page the address bar holds its URL (Next.js
    writes history before layout effects run). Navigation state handed to
    useNavigate is stored on that history entry, where React Router kept it,
    so it survives Back, Forward and a reload.
  */
  React.useLayoutEffect(() => {
    if (pending && samePath(pending.pathname, window.location.pathname)) {
      if (pending.state != null) {
        const entry = (window.history.state ?? {}) as Record<string, unknown>;
        window.history.replaceState({ ...entry, usr: pending.state, key: entry.key ?? createKey() }, '');
      }
      pending = null;
    }
    refresh();
  }, [pathname]);

  React.useEffect(() => {
    window.addEventListener('popstate', refresh);
    return () => window.removeEventListener('popstate', refresh);
  }, []);

  let location: LiveLocation;
  if (snapshot && samePath(snapshot.pathname, pathname)) {
    location = { ...snapshot, pathname };
  } else if (pending && samePath(pending.pathname, pathname)) {
    // Next.js is rendering the page a navigation asked for; the address bar follows on commit.
    location = { ...pending, pathname, key: 'pending' };
  } else if (last.current && samePath(last.current.pathname, pathname)) {
    // Back or Forward: the address bar has moved on and Next.js is about to follow.
    location = last.current;
  } else {
    location = { pathname, search: '', hash: '', state: null, key: 'default' };
  }

  React.useEffect(() => {
    last.current = location;
  });

  return (
    <Router location={location} navigator={navigator}>
      {children}
    </Router>
  );
}

/**
 * Gives a page its route parameters (useParams) from the same pattern it had
 * in the single-page app's route table. Next.js has already chosen the page;
 * this only reads the values out of the address. If the pattern somehow does
 * not match, the page still renders, without parameters, and shows its own
 * "not found" state.
 *
 * `search` is for an address twin (see the note at the top): the query string
 * the server rendered the page with. The page reads it while hydrating - so
 * its first render in the browser is the one the server sent - and the address
 * bar's own from then on, which carries the same values.
 */
export function RouteParams({
  pattern,
  search,
  children,
}: {
  pattern: string;
  search?: string;
  children: React.ReactNode;
}) {
  const hydrated = useHydrated();
  const current = useLocation();
  /*
    Given a location, <Routes> wraps the page in a location provider of its
    own; without one it does not. So a twin always passes one - the server's
    query string until hydration is over, the address bar's after - and the
    page is never remounted when hydration ends.
  */
  const location = search === undefined ? undefined : hydrated ? current : { ...current, search };
  return (
    <Routes location={location}>
      <Route path={pattern} element={children} />
      <Route path="*" element={children} />
    </Routes>
  );
}
