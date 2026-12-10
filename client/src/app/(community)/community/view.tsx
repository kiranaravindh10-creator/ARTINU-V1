'use client';

import CommunityFeedPage from '@/features/community/pages/CommunityFeedPage';
import { RouteParams } from '@/lib/next-router-bridge';

/**
 * The page component, as the single-page app renders it; see app/(community)/layout.tsx.
 * `search` comes from ./%5Fsearch: the query string the server rendered with.
 */
export default function FeedView({ search }: { search?: string }) {
  if (search === undefined) return <CommunityFeedPage />;
  return (
    <RouteParams pattern="/community" search={search}>
      <CommunityFeedPage />
    </RouteParams>
  );
}
