'use client';

import DiscoverPage from '@/features/community/pages/DiscoverPage';
import { RouteParams } from '@/lib/next-router-bridge';

/**
 * The page component, as the single-page app renders it; see app/(community)/layout.tsx.
 * `search` comes from ./%5Fsearch: the query string the server rendered with.
 */
export default function DiscoverView({ search }: { search?: string }) {
  if (search === undefined) return <DiscoverPage />;
  return (
    <RouteParams pattern="/community/discover" search={search}>
      <DiscoverPage />
    </RouteParams>
  );
}
