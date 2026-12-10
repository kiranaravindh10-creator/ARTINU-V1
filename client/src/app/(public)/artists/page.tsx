import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { qk } from '@/lib/query-keys';
import { ServerPrefetch } from '@/lib/server-prefetch';
import { catalogService } from '@/services/catalog.service';
import ArtistsView from './view';

/*
  The artists directory: featured photographers and the first page of the
  unfiltered directory, with ArtistsPage's keys and calls. A ?genre= or ?q=
  address is read in the browser once the page has hydrated, and the directory
  follows it.
*/
export const revalidate = 60;

const head = buildPageHead('/artists');
export const metadata: Metadata = head.metadata;

export default async function ArtistsRoute() {
  const data = new ServerPrefetch();
  const directoryParams = { q: undefined, genre: undefined, pageSize: 24 };
  await Promise.all([
    data.query(qk.artists({ featured: true }), () => catalogService.artists({ featured: true, pageSize: 8 })),
    data.query(qk.artists(directoryParams), () => catalogService.artists(directoryParams)),
  ]);

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <ArtistsView />
      </HydrationBoundary>
      <JsonLd data={head.jsonLd} />
    </>
  );
}
