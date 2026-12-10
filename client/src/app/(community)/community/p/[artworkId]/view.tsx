'use client';

import CommunityPostPage from '@/features/community/pages/CommunityPostPage';
import { RouteParams } from '@/lib/next-router-bridge';

/** The page component, as the single-page app renders it; see app/(community)/layout.tsx. */
export default function PostView() {
  return (
    <RouteParams pattern="/community/p/:artworkId">
      <CommunityPostPage />
    </RouteParams>
  );
}
