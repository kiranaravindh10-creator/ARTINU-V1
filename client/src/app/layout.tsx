import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { BOOT_PANEL_HTML, BOOT_SCRIPT, BOOT_STYLE } from './boot-shell';
import '../styles/globals.css';

/*
  The document shell: client/index.html, reproduced tag for tag (Stage 1 of the
  Next.js migration). Anything changed here changes every page.

  The viewport, theme-color and color-scheme tags come from `viewport` below,
  because Next.js writes its own viewport tag and two would conflict.
*/
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#14120f',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  /*
    The homepage hero photograph - the Largest Contentful Paint element -
    requested while the HTML is still parsing. Through React's preload() rather
    than a <link> element: React 19 hoists a rendered <link rel="preload"> into
    its own resource list and also keeps the element, which wrote the tag twice.
  */
  preload('/image/home-hero-cafe-1440.webp', {
    as: 'image',
    imageSrcSet:
      '/image/home-hero-cafe-640.webp 640w, /image/home-hero-cafe-1024.webp 1024w, /image/home-hero-cafe-1440.webp 1440w, /image/home-hero-cafe-1920.webp 1672w',
    imageSizes: '100vw',
    fetchPriority: 'high',
  });

  return (
    <html lang="en">
      <head>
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

        {/*
          Fallback title, description and social card for crawlers that never run
          JavaScript. Each carries data-rh="true" so app-entry.tsx removes them
          before the first render, leaving only the tags the route writes.
        */}
        <title data-rh="true">ARTINU | Photography &amp; Art Curation for Cafés in Bengaluru</title>
        <meta data-rh="true" name="description" content="Curated photography for cafés, restaurants and offices in Bengaluru (Bangalore). ARTINU prints, frames, installs and rotates artists' work every month." />
        <meta data-rh="true" property="og:site_name" content="ARTINU" />
        <meta data-rh="true" property="og:type" content="website" />
        <meta data-rh="true" property="og:title" content="ARTINU - Photography that brings spaces to life" />
        <meta data-rh="true" property="og:description" content="Curated photography on rotation for cafés, restaurants, offices and hotels in Bangalore. We print, frame, install and rotate the work." />
        <meta data-rh="true" property="og:image" content="https://artinu.in/image/artinu-share.jpg" />
        <meta data-rh="true" property="og:image:width" content="1122" />
        <meta data-rh="true" property="og:image:height" content="1402" />
        <meta data-rh="true" property="og:image:alt" content="A framed ARTINU print of Mahajala, a photograph of a tiger by S R Kiran Aravindh" />
        <meta data-rh="true" property="og:locale" content="en_IN" />
        <meta data-rh="true" name="twitter:card" content="summary_large_image" />
        <meta data-rh="true" name="twitter:title" content="ARTINU - Photography that brings spaces to life" />
        <meta data-rh="true" name="twitter:description" content="Curated photography on rotation for cafés, restaurants, offices and hotels in Bangalore." />
        <meta data-rh="true" name="twitter:image" content="https://artinu.in/image/artinu-share.jpg" />
        <meta data-rh="true" name="twitter:image:alt" content="A framed ARTINU print of Mahajala, a photograph of a tiger by S R Kiran Aravindh" />

        <style dangerouslySetInnerHTML={{ __html: BOOT_STYLE }} />
      </head>
      <body>
        {/* The app mounts here, in the browser only - nothing is rendered into it on the server. */}
        <div id="root">{children}</div>
        <div id="boot" role="alert" aria-live="polite" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BOOT_PANEL_HTML }} />
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </body>
    </html>
  );
}
