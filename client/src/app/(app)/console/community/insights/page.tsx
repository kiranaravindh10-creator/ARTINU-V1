'use client';

import { PermissionRoute } from '@/routes/guards';
import ConsoleCommunityInsightsPage from '@/features/console/pages/ConsoleCommunityInsightsPage';

export default function Route() {
  return (
    <PermissionRoute permission="community.insights" label="community insights">
      <ConsoleCommunityInsightsPage />
    </PermissionRoute>
  );
}
