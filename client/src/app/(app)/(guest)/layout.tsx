'use client';

import type { ReactNode } from 'react';
import { GuestOnlyRoute } from '@/routes/guards';

/* Guests only (routes/guards.tsx): a signed-in visitor goes on to ?next= or their home. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <GuestOnlyRoute>
      {children}
    </GuestOnlyRoute>
  );
}
