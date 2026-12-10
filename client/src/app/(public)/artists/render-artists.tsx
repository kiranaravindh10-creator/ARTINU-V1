import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { qk } from '@/lib/query-keys';
import { ServerPrefetch } from '@/lib/server-prefetch';
import { catalogService } from '@/services/catalog.service';
import ArtistsView from './view';

/*
  The artists directory, shared by its three routes:

    /artists                      this folder's page.tsx, built ahead (ISR)
    /artists?genre=street         ./genre/[genre], built ahead for every genre
    /artists?q=…                  ./%5Fsearch, rendered per request

  next.config.mjs rewrites the last two to their twin (see "Address twins" in
  lib/next-router-bridge.tsx), so the directory is filtered in the page's
  HTML, with the very keys and calls ArtistsPage makes - never the full
  directory first and the filtered one after hydration. A filter chosen on the
  page itself changes the address in place, as it always did.

  The head is /artists's for all three: MetaTags builds it from the pathname
  alone, so a filtered address has the same title, description and canonical.
*/

const head = buildPageHead('/artists');
export const artistsMetadata: Metadata = head.metadata;

export async function renderArtists(filter: { genre?: string; q?: string; search?: string } = {}) {
  const data = new ServerPrefetch();
  // As ArtistsPage reads them: an absent genre is 'all', an absent q is ''.
  const genre = filter.genre ?? 'all';
  const q = filter.q ?? '';
  const directoryParams = { q: q || undefined, genre: genre === 'all' ? undefined : genre, pageSize: 24 };
  await Promise.all([
    data.query(qk.artists({ featured: true }), () => catalogService.artists({ featured: true, pageSize: 8 })),
    data.query(qk.artists(directoryParams), () => catalogService.artists(directoryParams)),
  ]);

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <ArtistsView search={filter.search} />
      </HydrationBoundary>
      <JsonLd data={head.jsonLd} />
    </>
  );
}
