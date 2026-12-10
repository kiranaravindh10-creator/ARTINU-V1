'use client';

import { useEffect, useState, type ComponentType } from 'react';

/*
  Loads the single-page app in the browser and mounts it.

  The download starts as soon as this module runs in the browser - in parallel
  with Next.js hydrating the page - not after hydration. Measured on a
  throttled phone profile, waiting for hydration first delayed the app by about
  a second on every page; Vite started this download the moment the HTML
  arrived. Evaluating the app's modules early is safe: nothing in them touches
  the DOM, or creates the router, until the app renders, below.

  Not next/dynamic with ssr:false: that leaves markup in #root on the server.
  Nothing of the app is rendered here on the server, exactly like the empty
  <div id="root"> in index.html. The app itself cannot be rendered on the
  server: its screens need the session, which lives in the browser.
*/
const entry = typeof window === 'undefined' ? null : import('../app-entry');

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
const SHARE_IMAGE = 'https://artinu.in/image/artinu-share.jpg';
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

export function ClientApp() {
  const [Entry, setEntry] = useState<ComponentType | null>(null);

  useEffect(() => {
    let live = true;
    void entry?.then((module) => {
      if (live) setEntry(() => module.default);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <title>{Entry ? '' : FALLBACK_TITLE}</title>
      {Entry ? <Entry /> : <FallbackMeta />}
    </>
  );
}
