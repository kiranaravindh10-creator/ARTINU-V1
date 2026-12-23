'use client';

import { useEffect, type ReactNode } from 'react';
import { useHydrated } from '@/lib/hydration';

/*
  The frame of every screen that renders in the browser only: the Studio,
  Space, Console, account and sign-in screens, and the "not found" page.

  Their screens need the session, which lives in the browser, so - as with the
  single-page app before (migration stage 4 moved them onto Next.js routes) -
  nothing of them is rendered on the server. The server sends index.html's
  fallback head and an empty page; the screen renders straight after
  hydration, and on any later navigation at once. Each screen then writes its
  own head through react-helmet-async, as it always has.
*/

/*
  The fallback title, description and social card, for crawlers that never run
  JavaScript - index.html's tags, unchanged.

  They are rendered by React here (React hoists them into <head>) so that React
  also takes them away: the moment the app mounts, these are replaced by
  nothing, and each screen writes its own through react-helmet-async, leaving
  exactly one set - as main.tsx's clearBootstrapMeta() did by hand.

  The <title> element stays for as long as the app is mounted, emptied. The
  app's screens set the title through document.title, which writes into the
  first <title> in the document; keeping this one means that is always an
  element React owns, and removes when the visitor moves on to a page Next.js
  renders - rather than one the browser creates and nobody ever removes.
*/
const FALLBACK_TITLE = 'ARTINU | Photography & Art Curation for Cafés in Bengaluru';
const SHARE_IMAGE = 'https://www.artinu.in/image/artinu-share.jpg';
const SHARE_IMAGE_ALT = 'A framed ARTINU print of Mahajala, a photograph of a tiger by S R Kiran Aravindh';

function FallbackMeta() {
  return (
    <>
      <meta
        name="description"
        content="Curated photography for cafés, restaurants and offices in Bengaluru (Bangalore). ARTINU prints, frames, installs and rotates artists' work every month."
      />
      <meta property="og:site_name" content="ARTINU" />
      <meta property="og:type" content="website" />
      <meta property="og:title" content="ARTINU - Photography that brings spaces to life" />
      <meta
        property="og:description"
        content="Curated photography on rotation for cafés, restaurants, offices and hotels in Bangalore. We print, frame, install and rotate the work."
      />
      <meta property="og:image" content={SHARE_IMAGE} />
      <meta property="og:image:width" content="1122" />
      <meta property="og:image:height" content="1402" />
      <meta property="og:image:alt" content={SHARE_IMAGE_ALT} />
      <meta property="og:locale" content="en_IN" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content="ARTINU - Photography that brings spaces to life" />
      <meta
        name="twitter:description"
        content="Curated photography on rotation for cafés, restaurants, offices and hotels in Bangalore."
      />
      <meta name="twitter:image" content={SHARE_IMAGE} />
      <meta name="twitter:image:alt" content={SHARE_IMAGE_ALT} />
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();

  useEffect(() => {
    // Mounted: what the boot panel, and the regression harness, wait for.
    if (hydrated) window.__ARTINUMounted = true;
  }, [hydrated]);

  return (
    <>
      <title>{hydrated ? '' : FALLBACK_TITLE}</title>
      {hydrated ? children : <FallbackMeta />}
    </>
  );
}
