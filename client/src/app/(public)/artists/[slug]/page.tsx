import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cache } from 'react';
import { artistEntityMeta, type ArtistRecord } from '@/features/public/entity-meta';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { qk } from '@/lib/query-keys';
import { lookup, ServerPrefetch, type Lookup } from '@/lib/server-prefetch';
import { catalogService } from '@/services/catalog.service';
import ArtistView from './view';

/*
  One photographer: the profile and the first twelve photographs of "All Works",
  with ArtistProfilePage's keys and calls, and the profile's metadata and Person
  schema in the HTML (features/public/entity-meta.ts). Rendered on first request
  and cached for five minutes.
*/
export const revalidate = 300;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

/** One request per render, shared by generateMetadata and the page. */
const artistFor = cache((slug: string) => lookup(() => catalogService.artist(slug)));

function headFor(slug: string, artist: Lookup<ArtistRecord>) {
  const pathname = `/artists/${slug}`;
  if (artist.status === 'found') return buildPageHead(pathname, { entity: artistEntityMeta(artist.data) });
  // Missing: the page's NoIndex. Unknown: what the page wrote while it was still loading.
  return buildPageHead(pathname, { noindex: artist.status === 'missing' });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return headFor(slug, await artistFor(slug)).metadata;
}

export default async function ArtistRoute({ params }: Params) {
  const { slug } = await params;
  const artist = await artistFor(slug);

  const data = new ServerPrefetch();
  if (artist.status === 'found') data.set(qk.artist(slug), artist.data);
  if (artist.status !== 'missing') {
    // The works grid's first view: every category, one page of twelve.
    await data.query([...qk.artist(slug), 'artworks', 'all', 1], () =>
      catalogService.artistArtworks(slug, { category: undefined, pageSize: 12 }),
    );
  }

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <ArtistView />
      </HydrationBoundary>
      <JsonLd data={headFor(slug, artist).jsonLd} />
    </>
  );
}
