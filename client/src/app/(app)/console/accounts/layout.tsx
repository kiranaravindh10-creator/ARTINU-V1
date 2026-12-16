'use client';

import type { ReactNode } from 'react';
import { ModuleRoute } from '@/routes/guards';

/* GST is off in this version: the address goes to Finance (see the note in the former router.tsx). */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ModuleRoute module="accounts">
      {children}
    </ModuleRoute>
  );
}
