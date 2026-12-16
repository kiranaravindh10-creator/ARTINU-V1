'use client';

import { useState, type ReactNode } from 'react';
import { AppProviders } from '@/components/AppProviders';
import { NavigationProvider } from '@/lib/router';
import { createQueryClient, queryClient } from '@/lib/query';

/**
 * The app's providers, for every page (see AppProviders).
 *
 * In the browser this is the one query cache the whole visit shares - the
 * same instance the rest of the code imports as `queryClient`. On the server
 * each render gets a fresh one, so nothing one visitor's page fetched can
 * appear in another's.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => (typeof window === 'undefined' ? createQueryClient() : queryClient));
  // The location and navigation every screen reads (lib/router.tsx), around everything.
  return (
    <NavigationProvider>
      <AppProviders client={client}>{children}</AppProviders>
    </NavigationProvider>
  );
}
