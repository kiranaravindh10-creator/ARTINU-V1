'use client';

import type { ReactNode } from 'react';
import { OutletProvider } from '@/lib/router';
import ArtistLayout from '@/features/artist/ArtistLayout';
import { ProtectedRoute } from '@/routes/guards';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute roles={['artist']}>
      <OutletProvider outlet={children}>
        <ArtistLayout />
      </OutletProvider>
    </ProtectedRoute>
  );
}
