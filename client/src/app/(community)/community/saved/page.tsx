import type { Metadata } from 'next';
import { SAVED_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import SavedView from './view';

/* A signed-in visitor's saved photographs; see ./view.tsx for why the body renders in the browser. */
export const metadata: Metadata = buildEntityHead(SAVED_META).metadata;

export default function SavedRoute() {
  return <SavedView />;
}
