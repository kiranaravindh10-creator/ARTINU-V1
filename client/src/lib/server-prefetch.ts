import { dehydrate, QueryClient, type DehydratedState, type QueryKey } from '@tanstack/react-query';
import axios from 'axios';
import { api } from '@/lib/api';

/*
  Data for a public page rendered on the server (migration stage 2).

  The page's components ask for their data with useQuery exactly as before.
  Asked for here first, under the same query keys and through the same service
  functions, the answers travel to the browser inside the page
  (<HydrationBoundary>): the HTML already shows the photographs and the text,
  and the browser's first render finds the same data in its cache, so it
  matches the HTML instead of starting from a loading state.

  ── When the API is slow or asleep ──────────────────────────────────────────

  The API sleeps on its free plan and can take most of a minute to wake. A page
  never waits for that: everything a render asks for shares one time budget,
  and whatever has not answered by then is simply left out. The page renders
  without it, exactly as the app always rendered before its data arrived, and
  the browser fetches it as it always did. Nothing here can make a page fail.

  ── Freshness ───────────────────────────────────────────────────────────────

  The answers are handed over already stale (fetched "at time 0"). The page
  paints with them at once, and React Query fetches every one again as the
  page mounts, as the app always has - so a page cached on the server (see the
  routes' `revalidate`) never delays a change by even a second: a manager's new
  hero slides appear on the next visit, as before, just no longer behind a
  loading state. The answers are anonymous (the server has no session), and
  that same refetch brings a signed-in visitor's own state - a wishlist heart,
  a follow - as it did when the gallery painted from its localStorage copy.
*/

/** The whole budget for one page render's data. */
const BUDGET_MS = 3000;

/*
  The services' requests on the server end shortly after the budget instead of
  at the browser's 60 seconds (lib/api.ts), so an API that never answers leaves
  no request open behind a page that has long since been rendered. This module
  is only ever imported by server components, so the browser's setting is
  untouched.
*/
api.defaults.timeout = BUDGET_MS + 1000;

export class ServerPrefetch {
  private readonly client = new QueryClient();
  private readonly deadline = Date.now() + BUDGET_MS;

  /** The data, or undefined if the request failed or the budget ran out. */
  private async within<T>(queryFn: () => Promise<T>): Promise<T | undefined> {
    const remaining = this.deadline - Date.now();
    if (remaining <= 0) return undefined;

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        queryFn(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), remaining);
        }),
      ]);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  /** One useQuery's data, kept for the page under its key. */
  async query<T>(queryKey: QueryKey, queryFn: () => Promise<T>): Promise<T | undefined> {
    const data = await this.within(queryFn);
    if (data !== undefined) this.set(queryKey, data);
    return data;
  }

  /** A useInfiniteQuery's first page, kept as its page 1 (initialPageParam 1). */
  async firstPage<T>(queryKey: QueryKey, queryFn: () => Promise<T>): Promise<T | undefined> {
    const page = await this.within(queryFn);
    if (page !== undefined) this.set(queryKey, { pages: [page], pageParams: [1] });
    return page;
  }

  /** Data fetched elsewhere in the render (shared with generateMetadata). */
  set(queryKey: QueryKey, data: unknown): void {
    // Stale from the start: shown at once, fetched again on mount (see Freshness).
    this.client.setQueryData(queryKey, data, { updatedAt: 0 });
  }

  dehydrate(): DehydratedState {
    return dehydrate(this.client);
  }
}

/**
 * One record for a page's metadata and body, wrapped in React's cache() by
 * each route so generateMetadata and the page share a single request.
 *
 *   found    the record
 *   missing  the API answered 4xx (not 408 or 429): there is no such record,
 *            and the page will say so - the app marks that page noindex
 *            (components/seo/NoIndex)
 *   unknown  no answer in time, or a server error: the page renders as it did
 *            while loading, and the browser fetches the record
 */
export type Lookup<T> = { status: 'found'; data: T } | { status: 'missing' } | { status: 'unknown' };

export async function lookup<T>(queryFn: () => Promise<T>): Promise<Lookup<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const data = await Promise.race([
      queryFn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), BUDGET_MS);
      }),
    ]);
    return data === undefined || data === null ? { status: 'missing' } : { status: 'found', data };
  } catch (error) {
    const status = axios.isAxiosError(error) ? (error.response?.status ?? 0) : 0;
    // 429 (rate limited) and 408 say nothing about the record: treated as
    // missing, an existing photograph's page would be cached as "not found"
    // (noindex) until it revalidated. See the stage 4 rate-limit notes.
    if (status === 429 || status === 408) return { status: 'unknown' };
    return status >= 400 && status < 500 ? { status: 'missing' } : { status: 'unknown' };
  } finally {
    clearTimeout(timer);
  }
}
