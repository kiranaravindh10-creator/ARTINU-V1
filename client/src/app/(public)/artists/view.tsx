'use client';

import ArtistsPage from '@/features/public/pages/ArtistsPage';
import { RouteParams } from '@/lib/next-router-bridge';

/**
 * The page component, as the single-page app renders it; see app/(public)/layout.tsx.
 * `search` is given by the filtered twins (render-artists.tsx): the query
 * string the server rendered with, which ArtistsPage reads while hydrating.
 */
export default function ArtistsView({ search }: { search?: string }) {
  if (search === undefined) return <ArtistsPage />;
  return (
    <RouteParams pattern="/artists" search={search}>
      <ArtistsPage />
    </RouteParams>
  );
}
