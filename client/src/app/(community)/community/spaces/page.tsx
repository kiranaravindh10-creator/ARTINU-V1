import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { COMMUNITY_SPACES_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import { ServerPrefetch } from '@/lib/server-prefetch';
import { communityService } from '@/services/community.service';
import CommunitySpacesView from './view';

/*
  ARTINU in Spaces, in the community: every installation, unfiltered, with
  InSpacesGallery's key and call - the same for every visitor, so the page
  arrives with them, as /in-spaces does. Its canonical is /in-spaces.
*/
export const revalidate = 60;

export const metadata: Metadata = buildEntityHead(COMMUNITY_SPACES_META).metadata;

export default async function CommunitySpacesRoute() {
  const data = new ServerPrefetch();
  await data.query(['community', 'in-spaces', 'all'], () => communityService.inSpaces({ category: undefined }));

  return (
    <HydrationBoundary state={data.dehydrate()}>
      <CommunitySpacesView />
    </HydrationBoundary>
  );
}
