import type { Metadata } from 'next';
import { ACTIVITY_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import ActivityView from './view';

/* A signed-in visitor's own activity; see ./view.tsx for why the body renders in the browser. */
export const metadata: Metadata = buildEntityHead(ACTIVITY_META).metadata;

export default function ActivityRoute() {
  return <ActivityView />;
}
