'use client';

import type { ReactNode } from 'react';
import { OutletProvider } from '@/lib/router';
import SpaceLayout from '@/features/space/SpaceLayout';
import { ProtectedRoute } from '@/routes/guards';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute roles={['space_owner']}>
      <OutletProvider outlet={children}>
        <SpaceLayout />
      </OutletProvider>
    </ProtectedRoute>
  );
}
