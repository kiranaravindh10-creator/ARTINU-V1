'use client';

import SavedPage from '@/features/community/pages/SavedPage';
import { useHydrated } from '@/lib/hydration';
import { RouteFallback } from '@/routes/route-states';

/*
  Collections belong to the signed-in visitor, and the session lives in the
  browser. Rendered on the server, the page would arrive saying "Sign in to
  keep a collection" - to every visitor, signed in or not - and keep saying it
  until the page hydrated and the session came back. So the server sends the
  frame and the placeholder the single-page app showed while a page loaded,
  and the page renders in the browser straight after hydration, with exactly
  the first render it has always had.
*/
export default function SavedView() {
  return useHydrated() ? <SavedPage /> : <RouteFallback />;
}
