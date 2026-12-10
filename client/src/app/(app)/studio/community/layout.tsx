'use client';

import type { ReactNode } from 'react';
import { OutletProvider } from '@/lib/router';
import StudioCommunityLayout from '@/features/community/StudioCommunityLayout';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <OutletProvider outlet={children}>
        <StudioCommunityLayout />
      </OutletProvider>
  );
}
