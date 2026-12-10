'use client';

import SpaceLocationPage from '@/features/public/pages/SpaceLocationPage';
import { RouteParams } from '@/lib/next-router-bridge';

/** The page component, as the single-page app renders it; see app/(public)/layout.tsx. */
export default function SpaceLocationView() {
  return (
    <RouteParams pattern="/in-spaces/:slug">
      <SpaceLocationPage />
    </RouteParams>
  );
}
