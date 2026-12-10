'use client';

import { useEffect, type ReactNode } from 'react';
import { HeadOwnerProvider } from '@/components/seo';
import CommunityLayout from '@/features/community/CommunityLayout';
import { NextRouterBridge } from '@/lib/next-router-bridge';

/**
 * The community's frame around a page Next.js rendered: the same
 * CommunityLayout the single-page app uses, given the page as children instead
 * of an <Outlet />.
 *
 * As in the public site's frame (src/app/(public)/public-shell.tsx):
 * NextRouterBridge keeps the React Router links and hooks working, and
 * HeadOwnerProvider tells the pages' EntityMeta that the route's metadata has
 * already written the <head>.
 */
export function CommunityShell({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Hydrated and interactive: what the boot panel, and the regression
    // harness, wait for. The single-page app sets it when it mounts.
    window.__ARTINUMounted = true;
  }, []);

  return (
    <NextRouterBridge>
      <HeadOwnerProvider value="next">
        <CommunityLayout>{children}</CommunityLayout>
      </HeadOwnerProvider>
    </NextRouterBridge>
  );
}
