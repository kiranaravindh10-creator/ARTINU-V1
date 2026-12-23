import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { BOOT_SCRIPT_NEXT, BOOT_STYLE } from './boot-shell';
import { Providers } from './providers';
import { SESSION_RESTORE_SCRIPT } from './session-restore';
import { GA_SCRIPT } from '@/lib/google-analytics';
import '../styles/globals.css';

/*
  The document shell: client/index.html, reproduced tag for tag (Stage 1 of the
  Next.js migration). Anything changed here changes every page.

  The viewport, theme-color and color-scheme tags come from `viewport` below,
  because Next.js writes its own viewport tag and two would conflict.

  Stage 2 moved three things out:
    - the title, description and social tags: each public page's own come from
      its generateMetadata; the generic set for the single-page app's screens
      from the catch-all route (src/app/[...slug]/client-app.tsx);
    - the homepage hero preload, to the pages that use it (the homepage, and
      the catch-all route as index.html had it);
    - the boot panel's markup, which the boot script now creates (boot-shell.ts).
*/
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#14120f',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the session script below may add data-session
    // to <html> before React hydrates it (see session-restore.ts).
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SESSION_RESTORE_SCRIPT }} />
        {/* Google Analytics (see lib/google-analytics.ts) */}
        <script dangerouslySetInnerHTML={{ __html: GA_SCRIPT }} />
        {/* Favicon system */}
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="shortcut icon" type="image/x-icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon-180x180.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/android-chrome-192x192.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/android-chrome-512x512.png" />
        <meta name="msapplication-TileColor" content="#14120f" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        <link rel="mask-icon" href="/favicon.svg" color="#14120f" />
        <link rel="manifest" href="/site.webmanifest" />

        {/* Hosts the page contacts: image hosts, the API, fonts (see index.html for the reasoning). */}
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="" />
        <link rel="preconnect" href="https://zqiiobtvbakznwegzlox.supabase.co" crossOrigin="" />
        <link rel="preconnect" href="https://artinu-v1.onrender.com" crossOrigin="" />
        <link rel="preconnect" href="https://fonts.googleapis.com" crossOrigin="" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />

        <style dangerouslySetInnerHTML={{ __html: BOOT_STYLE }} />
      </head>
      <body>
        <div id="root">
          <Providers>{children}</Providers>
        </div>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT_NEXT }} />
      </body>
    </html>
  );
}
