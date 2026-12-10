import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cache } from 'react';
import { locationEntityMeta, type LocationRecord } from '@/features/public/entity-meta';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { lookup, ServerPrefetch, type Lookup } from '@/lib/server-prefetch';
import { communityService } from '@/services/community.service';
import SpaceLocationView from './view';

/*
  One ARTINU space, with SpaceLocationPage's key and call and its EntityMeta in
  the HTML. Like /in-spaces, the URL-level tags mark it noindex, as the app
  always has (see the note in ../page.tsx). Rendered on first request and
  cached for five minutes.
*/
export const revalidate = 300;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

/** One request per render, shared by generateMetadata and the page. */
const locationFor = cache((slug: string) => lookup(() => communityService.location(slug)));

function headFor(slug: string, location: Lookup<LocationRecord>) {
  const pathname = `/in-spaces/${slug}`;
  if (location.status === 'found') return buildPageHead(pathname, { entity: locationEntityMeta(location.data) });
  return buildPageHead(pathname, { noindex: location.status === 'missing' });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return headFor(slug, await locationFor(slug)).metadata;
}

export default async function SpaceLocationRoute({ params }: Params) {
  const { slug } = await params;
  const location = await locationFor(slug);

  const data = new ServerPrefetch();
  if (location.status === 'found') data.set(['community', 'location', slug], location.data);

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <SpaceLocationView />
      </HydrationBoundary>
      <JsonLd data={headFor(slug, location).jsonLd} />
    </>
  );
}
