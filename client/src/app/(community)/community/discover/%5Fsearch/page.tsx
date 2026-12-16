import type { Metadata } from 'next';
import { DISCOVER_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import { twinSearch, type SearchParams } from '../../../../twin-search';
import DiscoverView from '../view';

/*
  /community/discover?q=…&city=…&group=…&category=…, rewritten here by
  next.config.mjs: Discover with its search fields and filters filled in from
  the first paint. Rendered per request, with no API call - the photographers
  still load in the browser. A visitor never sees this path: it redirects to
  the address it serves.
*/
export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildEntityHead(DISCOVER_META).metadata;

export default async function DiscoverSearchRoute({ searchParams }: { searchParams: SearchParams }) {
  return <DiscoverView search={twinSearch(await searchParams, ['group', 'category', 'q', 'city'])} />;
}
