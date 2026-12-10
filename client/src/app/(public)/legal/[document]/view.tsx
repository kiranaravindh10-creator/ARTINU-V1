'use client';

import LegalPage from '@/features/public/pages/LegalPage';
import { RouteParams } from '@/lib/next-router-bridge';

/** The page component, as the single-page app renders it; see app/(public)/layout.tsx. */
export default function LegalView() {
  return (
    <RouteParams pattern="/legal/:document">
      <LegalPage />
    </RouteParams>
  );
}
