import type { Metadata } from 'next';
import { DISCOVER_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import DiscoverView from './view';

/*
  Discover photographers.

  The shelves and the search results are answered per visitor - the API marks
  the photographers this account follows and leaves a photographer's own card
  out of their list - so they load in the browser, as they always did. The
  server sends the heading, the search fields, the category chips and the
  loading placeholders. An address with ?q=, ?city=, ?group= or ?category= is
  served by ./%5Fsearch, with those filled in: DiscoverPage reads ?q= and ?city=
  once, when it first renders, so they must be there from the start.
*/
export const metadata: Metadata = buildEntityHead(DISCOVER_META).metadata;

export default function DiscoverRoute() {
  return <DiscoverView />;
}
