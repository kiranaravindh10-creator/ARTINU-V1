'use client';

import ActivityPage from '@/features/community/pages/ActivityPage';
import { useHydrated } from '@/lib/hydration';
import { RouteFallback } from '@/routes/route-states';

/*
  A visitor's activity belongs to their account, and the session lives in the
  browser. Rendered on the server, the page would arrive saying "Sign in to see
  your activity" to every visitor until the page hydrated and the session came
  back. So, as Collections (../saved/view.tsx), the server sends the frame and
  the single-page app's loading placeholder, and the page renders in the
  browser straight after hydration.
*/
export default function ActivityView() {
  return useHydrated() ? <ActivityPage /> : <RouteFallback />;
}
