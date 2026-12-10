import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { IN_SPACES_ENTITY_META } from '@/features/public/entity-meta';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { ServerPrefetch } from '@/lib/server-prefetch';
import { communityService } from '@/services/community.service';
import InSpacesView from './view';

/*
  ARTINU in Spaces: every installation, unfiltered, with InSpacesGallery's key
  and call.

  Its metadata is the page's own EntityMeta. lib/seo.ts has no entry for
  /in-spaces, so the URL-level tags treat it as an unknown address and mark it
  noindex - which the app has always done for this page, and this keeps. It is
  reported in the migration log rather than changed here.
*/
export const revalidate = 60;

const head = buildPageHead('/in-spaces', { entity: IN_SPACES_ENTITY_META });
export const metadata: Metadata = head.metadata;

export default async function InSpacesRoute() {
  const data = new ServerPrefetch();
  await data.query(['community', 'in-spaces', 'all'], () => communityService.inSpaces({ category: undefined }));

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <InSpacesView />
      </HydrationBoundary>
      <JsonLd data={head.jsonLd} />
    </>
  );
}
