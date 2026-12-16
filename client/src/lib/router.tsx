'use client';

import { useParams as useNextParams, usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { useHydrated } from '@/lib/hydration';

/*
  ARTINU's routing hooks and links, on Next.js (migration stage 4).

  Next.js chooses the page from the file system (src/app). The app's screens
  were written against React Router's hooks and components, and this module
  gives them the same names, signatures and behaviour on top of the Next.js
  router, so moving off React Router changed one import line per file:

    Link, NavLink, Navigate, Outlet       the same markup and click handling
    useLocation, useNavigate,             the same values, including the query
    useSearchParams, useParams, useMatch  string, hash and navigation state
    matchPath, matchRoutes, createPath    React Router's matching and ranking

  What it keeps from React Router's behaviour, deliberately:
    - a change of query string or hash on the same page goes straight to the
      address bar (pushState/replaceState) - no request, the page re-reads it;
    - navigation state (`navigate(to, { state })`) is stored on the history
      entry, at history.state.usr, so it survives Back, Forward and a reload;
    - Next.js never scrolls on a navigation: React Router never did. The public
      frame's ScrollToTop takes public pages to the top, as it always has;
    - NavLink's active rule, its "active" class and aria-current="page";
    - a link to the address already showing replaces the history entry.

  A page Next.js renders on the server cannot see the query string, hash or
  history state there. Until hydration is over the location carries the
  pathname only - so the browser's first render matches the server's - and the
  address bar's own from then on.
*/

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Location {
  pathname: string;
  search: string;
  hash: string;
  state: unknown;
  key: string;
}

export interface Path {
  pathname: string;
  search: string;
  hash: string;
}

export type To = string | Partial<Path>;

export interface NavigateOptions {
  replace?: boolean;
  state?: unknown;
  preventScrollReset?: boolean;
}

export interface NavigateFunction {
  (to: To, options?: NavigateOptions): void;
  (delta: number): void;
}

export interface PathMatch<Key extends string = string> {
  params: Record<Key, string | undefined>;
  pathname: string;
  pattern: { path: string; caseSensitive: boolean; end: boolean };
}

// ── The address: a store read from the address bar ────────────────────────────

let live: Location | null = null;
/** A navigation to another page that Next.js has not committed yet. */
let pending: Omit<Location, 'key'> | null = null;
const listeners = new Set<() => void>();

const createKey = () => Math.random().toString(36).slice(2, 10);
const notify = () => {
  for (const listener of listeners) listener();
};

function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

const samePath = (a: string, b: string) => a === b || decoded(a) === decoded(b);

function readAddressBar(): Location {
  const { pathname, search, hash } = window.location;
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
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): Location {
  if (!live) live = readAddressBar();
  return live;
}

const getServerSnapshot = (): Location | null => null;
const getPendingPathname = (): string | null => pending?.pathname ?? null;
const getNoPending = (): string | null => null;

// ── Address twins ─────────────────────────────────────────────────────────────

/*
  A few pages show something different for their query string from the very
  first paint: /artists?genre=street lists street photographers, and
  /community?tab=featured has the Featured tab selected. A statically built
  page cannot see the query string, so next.config.mjs rewrites those
  addresses to a twin of the page that can - /artists/genre/street (built per
  genre) or /community/_search (rendered per request) - and the twin passes
  the query string to RouteParams below. The address bar keeps the address the
  visitor asked for, but on the server Next.js reports the twin's path;
  visiblePath maps it back, so every screen sees the same address on the
  server as in the browser.
*/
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

// ── Paths ─────────────────────────────────────────────────────────────────────

export function createPath({ pathname = '/', search = '', hash = '' }: Partial<Path>): string {
  let path = pathname;
  if (search && search !== '?') path += search.charAt(0) === '?' ? search : `?${search}`;
  if (hash && hash !== '#') path += hash.charAt(0) === '#' ? hash : `#${hash}`;
  return path;
}

function parsePath(path: string): Partial<Path> {
  const parsed: Partial<Path> = {};
  let rest = path;
  const hashIndex = rest.indexOf('#');
  if (hashIndex >= 0) {
    parsed.hash = rest.slice(hashIndex);
    rest = rest.slice(0, hashIndex);
  }
  const searchIndex = rest.indexOf('?');
  if (searchIndex >= 0) {
    parsed.search = rest.slice(searchIndex);
    rest = rest.slice(0, searchIndex);
  }
  if (rest) parsed.pathname = rest;
  return parsed;
}

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * Where `to` leads from `from`, as React Router resolves it: a path replaces
 * the pathname; with no pathname the current one is kept, and the query
 * string and hash are the ones `to` gives - "#section" drops the query string,
 * "?a=1" drops the hash. (Every link in the app is absolute, a query string or
 * a hash; a relative path resolves against the current pathname.)
 */
function resolve(to: To, from: Path): Path {
  const target = typeof to === 'string' ? parsePath(to) : to;
  let pathname = target.pathname ?? from.pathname;
  if (target.pathname && !target.pathname.startsWith('/')) {
    const base = from.pathname.replace(/\/[^/]*$/, '');
    const segments = `${base}/${target.pathname}`.split('/');
    const out: string[] = [];
    for (const segment of segments) {
      if (segment === '..') out.pop();
      else if (segment !== '.' && segment !== '') out.push(segment);
    }
    pathname = `/${out.join('/')}`;
  }
  return { pathname, search: normalize(target.search, '?'), hash: normalize(target.hash, '#') };
}

const normalize = (value: string | undefined, prefix: string) =>
  !value || value === prefix ? '' : value.startsWith(prefix) ? value : `${prefix}${value}`;

// ── Matching (React Router's) ─────────────────────────────────────────────────

function compilePath(path: string, caseSensitive = false, end = true): [RegExp, string[]] {
  const params: string[] = [];
  let source =
    '^' +
    path
      .replace(/\/*\*?$/, '')
      .replace(/^\/*/, '/')
      .replace(/[\\.*+^${}|()[\]]/g, '\\$&')
      .replace(/\/:([\w-]+)(\?)?/g, (_, name: string, optional?: string) => {
        params.push(name);
        return optional ? '/?([^\\/]+)?' : '/([^\\/]+)';
      });
  if (path.endsWith('*')) {
    params.push('*');
    source += path === '*' || path === '/*' ? '(.*)$' : '(?:\\/(.+)|\\/*)$';
  } else if (end) {
    source += '\\/*$';
  } else if (path !== '' && path !== '/') {
    source += '(?:(?=\\/|$))';
  }
  return [new RegExp(source, caseSensitive ? undefined : 'i'), params];
}

export function matchPath<Key extends string = string>(
  pattern: string | { path: string; caseSensitive?: boolean; end?: boolean },
  pathname: string,
): PathMatch<Key> | null {
  const spec = typeof pattern === 'string' ? { path: pattern, caseSensitive: false, end: true } : pattern;
  const caseSensitive = spec.caseSensitive ?? false;
  const end = spec.end ?? true;
  const [matcher, names] = compilePath(spec.path, caseSensitive, end);
  const match = pathname.match(matcher);
  if (!match) return null;
  const params = {} as Record<Key, string | undefined>;
  names.forEach((name, index) => {
    const value = match[index + 1];
    params[name as Key] = value === undefined ? undefined : safeDecode(value);
  });
  return { params, pathname: match[0], pattern: { path: spec.path, caseSensitive, end } };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const isSplat = (segment: string) => segment === '*';

/** React Router's route score: static segments outrank dynamic ones, a splat ranks last. */
function computeScore(path: string): number {
  const segments = path.split('/');
  let score = segments.length;
  if (segments.some(isSplat)) score += -2;
  return segments
    .filter((segment) => !isSplat(segment))
    .reduce((total, segment) => total + (/^:[\w-]+$/.test(segment) ? 3 : segment === '' ? 1 : 10), score);
}

/**
 * The best match among a flat list of routes, ranked as React Router ranks
 * them (most specific first; ties keep their order). Only the flat form
 * DashboardShell uses is supported.
 */
export function matchRoutes<R extends { path: string }>(
  routes: R[],
  location: string | Partial<Path>,
): { route: R; params: Record<string, string | undefined>; pathname: string }[] | null {
  const pathname = typeof location === 'string' ? location : (location.pathname ?? '/');
  const ranked = routes
    .map((route, index) => ({ route, index, score: computeScore(route.path.startsWith('/') ? route.path : `/${route.path}`) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  for (const { route } of ranked) {
    const match = matchPath(route.path, pathname);
    if (match) return [{ route, params: match.params, pathname: match.pathname }];
  }
  return null;
}

// ── Context ──────────────────────────────────────────────────────────────────

const LocationContext = React.createContext<Location | null>(null);
/** A twin's query string, for its page only, until hydration is over (RouteParams). */
const LocationOverride = React.createContext<Location | null>(null);
const NavigateContext = React.createContext<NavigateFunction | null>(null);
const OutletContext = React.createContext<React.ReactNode>(null);

/**
 * Provides the location and navigation to everything below it. Rendered once,
 * in the root layout (src/app/providers.tsx).
 */
export function NavigationProvider({ children }: { children: React.ReactNode }) {
  const pathname = visiblePath(usePathname() ?? '/');
  const router = useRouter();
  const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const last = React.useRef<Location | null>(null);

  /*
    After Next.js commits a new page the address bar holds its URL (Next.js
    writes history before layout effects run). Navigation state handed to
    navigate() is stored on that history entry, where React Router kept it.
  */
  React.useLayoutEffect(() => {
    if (pending && samePath(pending.pathname, window.location.pathname)) {
      if (pending.state != null) {
        const entry = (window.history.state ?? {}) as Record<string, unknown>;
        window.history.replaceState({ ...entry, usr: pending.state, key: entry.key ?? createKey() }, '');
      }
      pending = null;
      notify();
    }
    refresh();
  }, [pathname]);

  React.useEffect(() => {
    window.addEventListener('popstate', refresh);
    return () => window.removeEventListener('popstate', refresh);
  }, []);

  let location: Location;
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

  const current = React.useRef(location);
  current.current = location;

  const navigate = React.useMemo<NavigateFunction>(() => {
    function go(to: To | number, options: NavigateOptions = {}) {
      if (typeof to === 'number') {
        window.history.go(to);
        return;
      }
      if (typeof to === 'string' && EXTERNAL.test(to)) {
        if (options.replace) window.location.replace(to);
        else window.location.assign(to);
        return;
      }
      const target = resolve(to, current.current);
      const href = createPath(target);
      const state = options.state ?? null;

      if (target.pathname === window.location.pathname) {
        /*
          Same page, new query string or hash: there is no other page to
          render, so the address bar changes directly, as React Router's own
          history did. Next.js follows History API changes, so its router
          stays in step without a request to the server.
        */
        const entry = { usr: state, key: createKey() };
        if (options.replace) window.history.replaceState(entry, '', href);
        else window.history.pushState(entry, '', href);
        refresh();
        return;
      }

      pending = { ...target, state };
      notify();
      if (options.replace) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    }
    return go as NavigateFunction;
  }, [router]);

  return (
    <NavigateContext.Provider value={navigate}>
      <LocationContext.Provider value={location}>{children}</LocationContext.Provider>
    </NavigateContext.Provider>
  );
}

function useRequired<T>(context: React.Context<T | null>, name: string): T {
  const value = React.useContext(context);
  if (value === null) throw new Error(`${name} must be used inside NavigationProvider (src/app/providers.tsx).`);
  return value;
}

// ── Hooks ────────────────────────────────────────────────────────────────────

export function useLocation(): Location {
  const override = React.useContext(LocationOverride);
  const location = useRequired(LocationContext, 'useLocation');
  return override ?? location;
}

export function useNavigate(): NavigateFunction {
  return useRequired(NavigateContext, 'useNavigate');
}

/**
 * The page's route parameters, from the dynamic segments Next.js matched -
 * named as they were in the app's route table ([artworkId], [slug], ...).
 */
export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>(): T {
  const params = useNextParams();
  return React.useMemo(() => {
    const out: Record<string, string | undefined> = {};
    for (const [key, value] of Object.entries(params ?? {})) {
      out[key] = Array.isArray(value) ? value.join('/') : value;
    }
    return out as T;
  }, [params]);
}

type SearchInit = URLSearchParams | string | Record<string, string | string[]> | [string, string][];

function toSearchParams(init: SearchInit): URLSearchParams {
  if (init instanceof URLSearchParams) return new URLSearchParams(init);
  if (typeof init === 'string' || Array.isArray(init)) return new URLSearchParams(init);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(init)) {
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, item);
  }
  return params;
}

export function useSearchParams(): [
  URLSearchParams,
  (next: SearchInit | ((previous: URLSearchParams) => SearchInit), options?: NavigateOptions) => void,
] {
  const location = useLocation();
  const navigate = useNavigate();
  const params = React.useMemo(() => new URLSearchParams(location.search), [location.search]);
  const current = React.useRef(params);
  current.current = params;
  const setParams = React.useCallback(
    (next: SearchInit | ((previous: URLSearchParams) => SearchInit), options?: NavigateOptions) => {
      const value = toSearchParams(typeof next === 'function' ? next(new URLSearchParams(current.current)) : next);
      navigate(`?${value}`, options);
    },
    [navigate],
  );
  return [params, setParams];
}

export function useMatch<Key extends string = string>(pattern: string | { path: string; caseSensitive?: boolean; end?: boolean }): PathMatch<Key> | null {
  const { pathname } = useLocation();
  return React.useMemo(() => matchPath<Key>(pattern, decoded(pathname)), [pattern, pathname]);
}

/**
 * The pathname the visitor is going to: the target of a navigation Next.js
 * has not committed yet, otherwise the current one. The dashboard sidebar
 * follows clicks with it in the same frame, while the screen swaps once ready.
 */
export function usePendingPathname(): string {
  const { pathname } = useLocation();
  const target = React.useSyncExternalStore(subscribe, getPendingPathname, getNoPending);
  return target ?? pathname;
}

// ── Components ───────────────────────────────────────────────────────────────

export interface LinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: To;
  replace?: boolean;
  state?: unknown;
  reloadDocument?: boolean;
  preventScrollReset?: boolean;
}

export const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { to, replace, state, reloadDocument, preventScrollReset: _preventScrollReset, onClick, target, ...rest },
  ref,
) {
  const location = useLocation();
  const navigate = useNavigate();
  const external = typeof to === 'string' && EXTERNAL.test(to);
  const href = external ? (to as string) : createPath(resolve(to, location));

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || external || reloadDocument) return;
    if (event.button !== 0 || (target && target !== '_self')) return;
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    // As React Router: a link to the address already showing replaces the entry.
    navigate(href, { replace: replace ?? createPath(location) === href, state });
  };

  return <a {...rest} href={href} target={target} onClick={handleClick} ref={ref} />;
});

interface NavLinkRenderProps {
  isActive: boolean;
  isPending: boolean;
  isTransitioning: boolean;
}

export interface NavLinkProps extends Omit<LinkProps, 'className' | 'style' | 'children'> {
  end?: boolean;
  caseSensitive?: boolean;
  className?: string | ((props: NavLinkRenderProps) => string | undefined);
  style?: React.CSSProperties | ((props: NavLinkRenderProps) => React.CSSProperties | undefined);
  children?: React.ReactNode | ((props: NavLinkRenderProps) => React.ReactNode);
}

export const NavLink = React.forwardRef<HTMLAnchorElement, NavLinkProps>(function NavLink(
  { to, end = false, caseSensitive = false, className: classNameProp, style: styleProp, children, 'aria-current': ariaCurrentProp = 'page', ...rest },
  ref,
) {
  const location = useLocation();
  let toPathname = resolve(to, location).pathname;
  let locationPathname = decoded(location.pathname);
  if (!caseSensitive) {
    toPathname = toPathname.toLowerCase();
    locationPathname = locationPathname.toLowerCase();
  }
  // React Router's rule: the same path, or (unless `end`) anything below it.
  const endSlash = toPathname !== '/' && toPathname.endsWith('/') ? toPathname.length - 1 : toPathname.length;
  const isActive =
    locationPathname === toPathname ||
    (!end && locationPathname.startsWith(toPathname) && locationPathname.charAt(endSlash) === '/');
  const props: NavLinkRenderProps = { isActive, isPending: false, isTransitioning: false };

  const className =
    typeof classNameProp === 'function' ? classNameProp(props) : [classNameProp, isActive ? 'active' : null].filter(Boolean).join(' ');
  const style = typeof styleProp === 'function' ? styleProp(props) : styleProp;

  return (
    <Link {...rest} ref={ref} to={to} aria-current={isActive ? ariaCurrentProp : undefined} className={className} style={style}>
      {typeof children === 'function' ? children(props) : children}
    </Link>
  );
});

/** Navigates once it has rendered, as React Router's <Navigate> does. */
export function Navigate({ to, replace, state }: { to: To; replace?: boolean; state?: unknown }) {
  const navigate = useNavigate();
  const target = typeof to === 'string' ? to : createPath(to);
  React.useEffect(() => {
    navigate(target, { replace, state });
    // Once, for the address it was rendered with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return null;
}

/**
 * Where a layout component renders its page. A Next.js layout gives the page
 * to OutletProvider, and the layout component - written for React Router -
 * renders it with <Outlet /> as it always did.
 */
export function Outlet() {
  return <>{React.useContext(OutletContext)}</>;
}

export function OutletProvider({ outlet, children }: { outlet: React.ReactNode; children: React.ReactNode }) {
  return <OutletContext.Provider value={outlet}>{children}</OutletContext.Provider>;
}

/**
 * For an address twin (see "Address twins" above): the page reads the query
 * string the server rendered with while it hydrates - so its first browser
 * render is the server's - and the address bar's from then on. Route
 * parameters come from Next.js (useParams); `pattern` is documentation only.
 */
export function RouteParams({ search, children }: { pattern?: string; search?: string; children: React.ReactNode }) {
  const hydrated = useHydrated();
  const location = useRequired(LocationContext, 'RouteParams');
  if (search === undefined) return <>{children}</>;
  return <LocationOverride.Provider value={hydrated ? null : { ...location, search }}>{children}</LocationOverride.Provider>;
}
