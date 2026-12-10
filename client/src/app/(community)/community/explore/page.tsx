import type { Metadata } from 'next';
import { EXPLORE_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import ExploreView from './view';

/*
  Explore through frames: the map. Leaflet draws it, and Leaflet needs a
  browser from the moment it is loaded, so the page body is rendered in the
  browser only - see ./view.tsx. The server sends the community's frame (with
  the map's wide layout) and the page's <head>.
*/
export const metadata: Metadata = buildEntityHead(EXPLORE_META).metadata;

export default function ExploreRoute() {
  return <ExploreView />;
}
