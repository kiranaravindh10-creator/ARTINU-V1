'use client';

import { RouteError } from '@/routes/route-states';

/** A screen that failed to render: the same page React Router's errorElement showed. */
export default function AppError({ error }: { error: Error & { digest?: string } }) {
  return <RouteError error={error} />;
}
