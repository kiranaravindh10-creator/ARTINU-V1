'use client';

import ThemeDetailPage from '@/features/community/pages/ThemeDetailPage';
import { RouteParams } from '@/lib/next-router-bridge';

/** The page component, as the single-page app renders it; see app/(community)/layout.tsx. */
export default function ThemeView() {
  return (
    <RouteParams pattern="/community/themes/:slug">
      <ThemeDetailPage />
    </RouteParams>
  );
}
