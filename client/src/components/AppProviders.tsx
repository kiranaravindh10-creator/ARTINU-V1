'use client';

import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import type * as React from 'react';
import { Toaster } from 'sonner';
import { HelmetProvider } from 'react-helmet-async';
import { AppErrorBoundary } from '@/components/layout/AppErrorBoundary';
import { TooltipProvider } from '@/components/ui/menu';
import { AuthProvider } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import { ContentSSEProvider } from '@/components/ContentSSEProvider';
import { MobileGate } from '@/components/MobileGate';
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner';
import { SessionRestoreSignal } from '@/components/SessionRestoreSignal';
import { SupportSessionBanner } from '@/components/support/SupportSessionBanner';
import { queryClient as browserQueryClient } from '@/lib/query';

/**
 * Everything that wraps every screen: the session, the cart, the query cache,
 * tooltips, the banners and the toaster.
 *
 * Under Next.js this sits in the root layout, so it stays mounted while a
 * visitor moves between the server-rendered public pages and the rest of the
 * app: the session, the cache and the live-update connection carry across.
 * `children` takes the place the router had in App.tsx, which keeps the DOM
 * inside #root exactly as it was: the noise layer, the banners, the screen,
 * then the toaster.
 */
export function AppProviders({
  children,
  client = browserQueryClient,
}: {
  children: React.ReactNode;
  client?: QueryClient;
}) {
  return (
    <HelmetProvider>
      <AppErrorBoundary>
        <QueryClientProvider client={client}>
          <AuthProvider>
            <CartProvider>
              <TooltipProvider delayDuration={200} skipDelayDuration={400}>
                <div className="bg-noise" />
                <ContentSSEProvider />
                {/* Renders nothing; see src/app/session-restore.ts. */}
                <SessionRestoreSignal />
                {/* Above everything while an administrator is assisting an account. */}
                <SupportSessionBanner />
                {/* Above everything while the server is in read-only mode. */}
                <ReadOnlyBanner />
                {children}
                {/* Asks for a mobile number when a signed-in account has none. */}
                <MobileGate />
                <Toaster
                  position="bottom-right"
                  gap={10}
                  toastOptions={{
                    classNames: {
                      toast:
                        'rounded-md border border-line bg-surface text-ink shadow-lifted font-sans text-sm',
                      description: 'text-muted',
                      actionButton: 'bg-ink text-canvas rounded-sm',
                      cancelButton: 'bg-sand text-ink rounded-sm',
                      error: 'border-danger/30',
                      success: 'border-success/30',
                    },
                  }}
                />
              </TooltipProvider>
            </CartProvider>
          </AuthProvider>
        </QueryClientProvider>
      </AppErrorBoundary>
    </HelmetProvider>
  );
}
