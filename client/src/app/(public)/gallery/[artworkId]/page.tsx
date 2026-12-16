import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cache } from 'react';
import { artworkEntityMeta, type ArtworkRecord } from '@/features/public/entity-meta';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { qk } from '@/lib/query-keys';
import { lookup, ServerPrefetch, type Lookup } from '@/lib/server-prefetch';
import { catalogService } from '@/services/catalog.service';
import ArtworkView from './view';

/*
  One photograph.

  Its title, description, share image and structured data are in the HTML the
  server sends - the same tags ArtworkDetailPage writes once it runs (see
  features/public/entity-meta.ts). That is what a link preview is built from:
  WhatsApp, Instagram, Facebook, X, LinkedIn and the rest read the HTML and run
  no JavaScript, and they now get the photograph, resized to 1200px, instead of
  the site card. This replaces the Vercel edge middleware (middleware.ts at the
  repository root), which answered only crawlers it recognised and only for
  this route; every reader, crawler or not, now gets the same page.

  Rendered on first request and cached for five minutes, as that middleware's
  answers were (s-maxage=300).
*/
export const revalidate = 300;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ artworkId: string }> };

/** One request per render, shared by generateMetadata and the page. */
const artworkFor = cache((id: string) => lookup(() => catalogService.artwork(id)));

function headFor(id: string, artwork: Lookup<ArtworkRecord>) {
  const pathname = `/gallery/${id}`;
  if (artwork.status === 'found') return buildPageHead(pathname, { entity: artworkEntityMeta(artwork.data) });
  // Missing: the page's NoIndex. Unknown: what the page wrote while it was still loading.
  return buildPageHead(pathname, { noindex: artwork.status === 'missing' });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { artworkId } = await params;
  return headFor(artworkId, await artworkFor(artworkId)).metadata;
}

export default async function ArtworkRoute({ params }: Params) {
  const { artworkId } = await params;
  const artwork = await artworkFor(artworkId);

  const data = new ServerPrefetch();
  if (artwork.status === 'found') data.set(qk.artwork(artworkId), artwork.data);
  if (artwork.status !== 'missing') {
    await data.query(qk.artworkRelated(artworkId), () => catalogService.related(artworkId, 8));
  }

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <ArtworkView />
      </HydrationBoundary>
      <JsonLd data={headFor(artworkId, artwork).jsonLd} />
    </>
  );
}
