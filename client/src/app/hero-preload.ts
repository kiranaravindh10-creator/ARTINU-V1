import { preload } from 'react-dom';

/**
 * The homepage hero photograph - its Largest Contentful Paint element -
 * requested while the HTML is still parsing.
 *
 * `imagesrcset` mirrors the srcSet in HomePage exactly, so a phone preloads the
 * small file rather than the desktop one. Through React's preload() rather than
 * a <link> element: React 19 hoists a rendered <link rel="preload"> into its own
 * resource list and also keeps the element, which wrote the tag twice.
 *
 * index.html preloaded it on every address, because one file served them all.
 * Now the homepage asks for it, and so does the catch-all route, which serves
 * the single-page app's screens exactly as index.html did. The other public
 * pages are rendered with their own photographs in the HTML, and a high
 * priority download of a photograph they never show would compete with them.
 */
export function preloadHomeHero(): void {
  preload('/image/home-hero-cafe-1440.webp', {
    as: 'image',
    imageSrcSet:
      '/image/home-hero-cafe-640.webp 640w, /image/home-hero-cafe-1024.webp 1024w, /image/home-hero-cafe-1440.webp 1440w, /image/home-hero-cafe-1920.webp 1672w',
    imageSizes: '100vw',
    fetchPriority: 'high',
  });
}
