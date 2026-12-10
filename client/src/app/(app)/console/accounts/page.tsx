'use client';

import { Navigate } from '@/lib/router';

export default function Route() {
  return (
    <Navigate to="/console/finance" replace />
  );
}
