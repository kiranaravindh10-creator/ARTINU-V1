import type { Metadata } from 'next';
import { twinSearch, type SearchParams } from '../../../twin-search';
import { artistsMetadata, renderArtists } from '../render-artists';

/*
  /artists?q=<search> (with or without ?genre=), rewritten here by
  next.config.mjs. A search can be anything, so it is rendered per request
  rather than built ahead; the 3-second budget in lib/server-prefetch.ts still
  applies, and past it the page arrives with ArtistsPage's own skeletons and
  fills in in the browser. A visitor never sees this path: it redirects to the
  address it serves.
*/
export const dynamic = 'force-dynamic';

export const metadata: Metadata = artistsMetadata;

export default async function ArtistsSearchRoute({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const search = twinSearch(query, ['genre', 'q']);
  const params = new URLSearchParams(search);
  return renderArtists({ genre: params.get('genre') ?? undefined, q: params.get('q') ?? '', search });
}
