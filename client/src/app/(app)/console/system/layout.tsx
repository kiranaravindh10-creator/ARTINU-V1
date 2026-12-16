'use client';

import type { ReactNode } from 'react';
import { ModuleRoute } from '@/routes/guards';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ModuleRoute module="system">
      {children}
    </ModuleRoute>
  );
}
