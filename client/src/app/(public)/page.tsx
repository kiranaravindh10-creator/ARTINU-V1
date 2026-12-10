import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { qk } from '@/lib/query-keys';
import { ServerPrefetch } from '@/lib/server-prefetch';
import { catalogService } from '@/services/catalog.service';
import { contentService, SLIDESHOW_CONTENT_ID } from '@/services/content.service';
import { preloadHomeHero } from '../hero-preload';
import HomeView from './home-view';

/*
  The homepage. Its hero, curated sections and popular photographs come from
  the API, fetched here with the same keys and calls as HomePage's own queries
  (see lib/server-prefetch.ts), so the HTML arrives with the curated carousel
  rather than the standing fallback. Re-rendered at most once a minute; the
  browser refreshes every answer on mount regardless.
*/
export const revalidate = 60;

const head = buildPageHead('/');
export const metadata: Metadata = head.metadata;

export default async function HomeRoute() {
  preloadHomeHero();

  const data = new ServerPrefetch();
  await Promise.all([
    data.query(['content-manager', 'hero-slides', 'active'], () => contentService.getActiveHeroSlides()),
    data.query(['content', SLIDESHOW_CONTENT_ID], () => contentService.getSlideshowSettings()),
    data.query(['content', 'homepage_testimonials'], () => contentService.getContent('homepage_testimonials')),
    data.query(['content-manager', 'cafes', 'active'], () => contentService.getActiveCafes()),
    data.query(qk.gallery({ sort: 'popular', pageSize: 8 }), () =>
      catalogService.gallery({ sort: 'popular', pageSize: 8 }),
    ),
    (async () => {
      // FeaturedCollectionsSection: the manager's pointers, then the photographs they point at.
      const collections = await data.query(['content-manager', 'featured-collections', 'active'], () =>
        contentService.getActiveFeaturedCollections(),
      );
      const ids = (collections ?? [])
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((entry) => entry.collectionId)
        .filter(Boolean);
      if (ids.length > 0) {
        await data.query(qk.gallery({ ids, pageSize: 24 }), () => catalogService.gallery({ ids, pageSize: 24 }));
      }
    })(),
  ]);

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <HomeView />
      </HydrationBoundary>
      <JsonLd data={head.jsonLd} />
    </>
  );
}
