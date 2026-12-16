'use client';

import dynamic from 'next/dynamic';
import { RouteFallback } from '@/routes/route-states';

/*
  ExploreMapPage imports Leaflet, which reads `window` as soon as it is
  loaded, so it is never loaded on the server. Until it has loaded in the
  browser the page shows the same placeholder the single-page app showed while
  any page's code loaded (lazyPage in the former React Router table).
*/
const ExploreMapPage = dynamic(() => import('@/features/community/pages/ExploreMapPage'), {
  ssr: false,
  loading: () => <RouteFallback />,
});

/** The page component, as the single-page app renders it; see app/(community)/layout.tsx. */
export default function ExploreView() {
  return <ExploreMapPage />;
}
