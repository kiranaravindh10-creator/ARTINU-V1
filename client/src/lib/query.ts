import { QueryCache, QueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { toast } from 'sonner';

/**
 * Surfaces every failed query once, wherever it happened.
 *
 * Most pages render `{isLoading ? <Skeleton/> : data ? <list/> : <EmptyState/>}`.
 * When a request fails, `data` stays undefined and that chain lands on the
 * empty state — so the screen says "no employees yet" when the truth is "we
 * could not reach the server". That is the more damaging of the two, because
 * it reads as data loss rather than a network blip.
 *
 * Pages that need it still render an inline ErrorState with a retry. This is
 * the floor beneath them: no failure is ever completely silent, in any of the
 * thirty-odd screens, without touching thirty files.
 */
const recentlyReported = new Map<string, number>();

/** One message per query key per minute — a retry storm is one problem, not six. */
function reportOnce(key: string, message: string) {
  const now = Date.now();
  const last = recentlyReported.get(key) ?? 0;
  if (now - last < 60_000) return;

  recentlyReported.set(key, now);
  // Unbounded growth would be a slow leak in a long-lived tab.
  if (recentlyReported.size > 100) {
    for (const [k, at] of recentlyReported) {
      if (now - at > 60_000) recentlyReported.delete(k);
    }
  }
  toast.error(message);
}

function describe(error: unknown): string | null {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0;

    // 401 is handled by the auth layer, which redirects to sign-in — a toast
    // here would just add noise to an expected sign-out.
    if (status === 401) return null;

    const server = (error.response?.data as { message?: string } | undefined)?.message;
    if (server) return server;
    if (status === 403) return 'You do not have access to that.';
    if (status === 404) return 'We could not find that.';
    if (status >= 500) return 'The server had a problem. Please try again.';
    if (!error.response) return 'No response from the server - check your connection.';
  }
  return error instanceof Error ? error.message : 'Something went wrong.';
}

/**
 * A client with the app's defaults.
 *
 * The browser keeps one for the whole visit (`queryClient` below). A server
 * render of a page builds its own, per request, so one visitor's answers can
 * never end up in another visitor's page.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // A background refetch that fails while good data is already on screen
        // is not worth interrupting anyone for.
        if (query.state.data !== undefined) return;

        const message = describe(error);
        if (message) reportOnce(JSON.stringify(query.queryKey), message);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          // Never retry a request the server has already judged — a 4xx won't change.
          if (axios.isAxiosError(error)) {
            const status = error.response?.status ?? 0;
            if (status >= 400 && status < 500) return false;
          }
          return failureCount < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}

export const queryClient = createQueryClient();

// Query keys live in their own module so server components can use them
// without importing the browser query client (see lib/server-prefetch.ts).
export { qk } from './query-keys';
