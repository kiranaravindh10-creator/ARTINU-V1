import type { Metadata } from 'next';
import { COMMUNITY_FEED_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import { twinSearch, type SearchParams } from '../../../twin-search';
import FeedView from '../view';

/*
  /community?tab=…&category=…, rewritten here by next.config.mjs: the feed with
  that tab and category selected in its HTML, instead of "For you" until the
  page hydrates. Rendered per request, which costs no API call - the
  photographs still load in the browser. A visitor never sees this path: it
  redirects to the address it serves.
*/
export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildEntityHead(COMMUNITY_FEED_META).metadata;

export default async function CommunityFeedSearchRoute({ searchParams }: { searchParams: SearchParams }) {
  return <FeedView search={twinSearch(await searchParams, ['tab', 'category'])} />;
}
