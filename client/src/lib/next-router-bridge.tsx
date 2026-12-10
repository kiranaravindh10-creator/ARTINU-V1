'use client';

import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { createPath, Route, Router, Routes, type Navigator, type To } from 'react-router-dom';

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
*/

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
    function go(to: To, state: unknown, replace: boolean, preventScrollReset?: boolean) {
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
      const options = { scroll: !preventScrollReset };
      if (replace) router.replace(href, options);
      else router.push(href, options);
    }

    return {
      createHref: (to) => (typeof to === 'string' ? to : createPath(to)),
      go: (delta) => window.history.go(delta),
      push: (to, state, opts) => go(to, state, false, opts?.preventScrollReset),
      replace: (to, state, opts) => go(to, state, true, opts?.preventScrollReset),
    };
  }, [router]);
}

export function NextRouterBridge({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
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
 */
export function RouteParams({ pattern, children }: { pattern: string; children: React.ReactNode }) {
  return (
    <Routes>
      <Route path={pattern} element={children} />
      <Route path="*" element={children} />
    </Routes>
  );
}
