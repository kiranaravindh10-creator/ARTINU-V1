import type { Metadata } from 'next';
import { THEMES_META } from '@/features/community/entity-meta';
import { buildEntityHead } from '@/lib/page-head';
import ThemesView from './view';

/*
  The weekly themes. The list is the same for everyone, but how it reads
  depends on the visitor's clock: each theme's dates are shown in the
  browser's time zone, and "Open", "Coming up" and "Closed" are worked out
  from today's date. Rendered on the server, those could disagree with the
  browser (in any time zone west of UTC, or across midnight), so the list
  loads in the browser, as it always did. The server sends the heading and
  the loading placeholders.
*/
export const metadata: Metadata = buildEntityHead(THEMES_META).metadata;

export default function ThemesRoute() {
  return <ThemesView />;
}
