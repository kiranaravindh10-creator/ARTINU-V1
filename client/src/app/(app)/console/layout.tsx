'use client';

import type { ReactNode } from 'react';
import { INTERNAL_ROLES, type Role } from '@artinu/shared';
import { OutletProvider } from '@/lib/router';
import ConsoleLayout from '@/features/console/ConsoleLayout';
import { ProtectedRoute } from '@/routes/guards';

const INTERNAL = INTERNAL_ROLES as unknown as Role[];

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute roles={INTERNAL}>
      <OutletProvider outlet={children}>
        <ConsoleLayout />
      </OutletProvider>
    </ProtectedRoute>
  );
}
