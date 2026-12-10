'use client';

import { Navigate } from '@/lib/router';

export default function Route() {
  return (
    <Navigate to="/register/artist" replace />
  );
}
