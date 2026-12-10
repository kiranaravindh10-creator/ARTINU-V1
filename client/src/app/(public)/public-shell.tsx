'use client';

import { useEffect, type ReactNode } from 'react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { HeadOwnerProvider } from '@/components/seo';
import { NextRouterBridge } from '@/lib/next-router-bridge';

/**
 * The public site's frame - navigation, footer, help desk - around a page
 * Next.js rendered. The same PublicLayout the single-page app uses, given the
 * page as children instead of an <Outlet />.
 *
 * NextRouterBridge lets the frame and the pages keep their React Router links
 * and hooks (see lib/next-router-bridge.tsx). HeadOwnerProvider tells their
 * MetaTags and EntityMeta that the route's generateMetadata has already
 * written the <head>.
 */
export function PublicShell({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Hydrated and interactive: what the boot panel, and the regression
    // harness, wait for. The single-page app sets it when it mounts.
    window.__ARTINUMounted = true;
  }, []);

  return (
    <NextRouterBridge>
      <HeadOwnerProvider value="next">
        <PublicLayout>{children}</PublicLayout>
      </HeadOwnerProvider>
    </NextRouterBridge>
  );
}
