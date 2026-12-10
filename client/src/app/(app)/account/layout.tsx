'use client';

import type { ReactNode } from 'react';
import { ProtectedRoute } from '@/routes/guards';

/* Any signed-in visitor: the must-change-password page cannot sit under a role. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      {children}
    </ProtectedRoute>
  );
}
