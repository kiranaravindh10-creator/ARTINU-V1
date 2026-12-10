import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { qk } from '@/lib/query-keys';
import { ServerPrefetch } from '@/lib/server-prefetch';
import { catalogService } from '@/services/catalog.service';
import { contentService } from '@/services/content.service';
import { GALLERY_PHOTO_REVEAL } from './photo-reveal';
import GalleryView from './view';

/*
  The gallery: the first page of the default view (newest first, no search),
  the Curator's Top Picks and the photographers' wall at the top, with the
  same keys and calls as GalleryPage and GalleryCommunityHero. A search or a
  different sort is the browser's, as before.
*/
export const revalidate = 60;

const head = buildPageHead('/gallery');
export const metadata: Metadata = head.metadata;

export default async function GalleryRoute() {
  const data = new ServerPrefetch();
  await Promise.all([
    data.firstPage(qk.galleryInfinite({ sort: 'latest', search: undefined }), () =>
      catalogService.gallery({ sort: 'latest', q: undefined, page: 1, pageSize: 24 }),
    ),
    (async () => {
      const top20Content = await data.query(['content', 'gallery_top_20'], () =>
        contentService.getContent('gallery_top_20'),
      );
      const top20Ids =
        Array.isArray(top20Content?.data) && top20Content.data.length > 0 ? top20Content.data : undefined;
      if (top20Ids) {
        await data.query(qk.gallery({ ids: top20Ids, pageSize: 20 }), () =>
          catalogService.gallery({ ids: top20Ids, pageSize: 20 }),
        );
      }
    })(),
    data.query(qk.artists({ galleryHero: true }), () => catalogService.artists({ pageSize: 12 })),
  ]);

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <GalleryView />
      </HydrationBoundary>
      <JsonLd data={head.jsonLd} />
      {/* Shows each photograph as soon as it has downloaded; see ./photo-reveal.ts. */}
      <script dangerouslySetInnerHTML={{ __html: GALLERY_PHOTO_REVEAL }} />
    </>
  );
}
