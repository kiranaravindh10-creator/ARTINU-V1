import type { Metadata } from 'next';
import { COMMUNITY_FEED_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import FeedView from './view';

/*
  The community feed.

  Its photographs are chosen per visitor ("For you" learns from what this
  browser has appreciated; "Following" is the account's), and each carries
  whether this visitor has appreciated or saved it - so they load in the
  browser, as they always did. The server sends the heading, the tabs and the
  loading placeholders. An address with ?tab= or ?category= is served by
  ./%5Fsearch, with that tab and category already selected.
*/
export const metadata: Metadata = buildEntityHead(COMMUNITY_FEED_META).metadata;

export default function CommunityFeedRoute() {
  return <FeedView />;
}
