'use client';

import { RouteError } from '@/routes/route-states';

/** A community page that failed to render: the page React Router's errorElement showed. */
export default function CommunityError({ error }: { error: Error & { digest?: string } }) {
  return <RouteError error={error} />;
}
