'use client';

import ArtworkDetailPage from '@/features/public/pages/ArtworkDetailPage';
import { RouteParams } from '@/lib/next-router-bridge';

/** The page component, as the single-page app renders it; see app/(public)/layout.tsx. */
export default function ArtworkView() {
  return (
    <RouteParams pattern="/gallery/:artworkId">
      <ArtworkDetailPage />
    </RouteParams>
  );
}
