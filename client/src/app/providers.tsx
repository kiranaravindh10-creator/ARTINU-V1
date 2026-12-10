'use client';

import { useState, type ReactNode } from 'react';
import { AppProviders } from '@/components/AppProviders';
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
  return <AppProviders client={client}>{children}</AppProviders>;
}
