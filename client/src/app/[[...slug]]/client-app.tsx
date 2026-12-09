'use client';

import { useEffect, useState, type ComponentType } from 'react';

/*
  Loads the existing app in the browser and mounts it.

  The download starts as soon as this module runs in the browser - in parallel
  with Next.js hydrating the page - not after hydration. Measured on a
  throttled phone profile, waiting for hydration first delayed the app by about
  a second on every page; Vite started this download the moment the HTML
  arrived. Evaluating the app's modules early is safe: nothing in them touches
  the DOM until the app renders, below. (React 19 tolerates elements such as
  injected <style> tags appearing in <head> during hydration.)

  Not next/dynamic with ssr:false: that leaves markup in #root on the server,
  and the boot panel's mount check (#root has children) would then pass before
  the app had started. Nothing is rendered here on the server, exactly like the
  empty <div id="root"> in index.html. The app itself cannot be imported on the
  server: the router is created from window.location when its module loads.
*/
const entry = typeof window === 'undefined' ? null : import('../app-entry');

/*
  Removes the fallback title, description and social tags (data-rh="true")
  before the app first renders, so each route leaves exactly one set - its own
  (see the note in src/main.tsx). It runs here, after hydration, because those
  tags are rendered by the root layout: removing them before React has hydrated
  the <head> would be a hydration mismatch.
*/
function clearBootstrapMeta(): void {
  document
    .querySelectorAll('head > meta[data-rh="true"], head > link[data-rh="true"], head > title[data-rh="true"]')
    .forEach((node) => node.remove());
}

export function ClientApp() {
  const [Entry, setEntry] = useState<ComponentType | null>(null);

  useEffect(() => {
    let live = true;
    void entry?.then((module) => {
      if (!live) return;
      clearBootstrapMeta();
      setEntry(() => module.default);
    });
    return () => {
      live = false;
    };
  }, []);

  return Entry ? <Entry /> : null;
}
