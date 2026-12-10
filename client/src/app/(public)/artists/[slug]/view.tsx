'use client';

import ArtistProfilePage from '@/features/public/pages/ArtistProfilePage';
import { RouteParams } from '@/lib/next-router-bridge';

/** The page component, as the single-page app renders it; see app/(public)/layout.tsx. */
export default function ArtistView() {
  return (
    <RouteParams pattern="/artists/:slug">
      <ArtistProfilePage />
    </RouteParams>
  );
}
