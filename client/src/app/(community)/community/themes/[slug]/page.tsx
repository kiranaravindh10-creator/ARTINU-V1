import type { CommunityThemeDetail } from '@artinu/shared';
import type { Metadata } from 'next';
import { cache } from 'react';
import { themeEntityMeta } from '@/features/community/entity-meta';
import { api } from '@/lib/api';
import { buildEntityHead } from '@/lib/page-head';
import { lookup } from '@/lib/server-prefetch';
import ThemeView from './view';

/*
  One weekly theme.

  Its title, description and cover are in the HTML's <head> - what
  ThemeDetailPage writes once the theme has loaded - so a shared link previews
  properly. The page body loads in the browser, as it always did: its entries
  carry this visitor's appreciations, a signed-in photographer gets the panel
  to enter their own work, and the dates depend on the visitor's clock (see
  ../page.tsx).

  Rendered on first request and cached for five minutes, like the other pages
  about one record.
*/
export const revalidate = 300;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

/*
  The theme as an anonymous reader gets it, for the <head> only. Requested
  directly rather than through communityService.theme, which also sends the
  browser's visitor id: the server is not a visitor.
*/
const themeFor = cache((slug: string) =>
  lookup(async () => (await api.get<CommunityThemeDetail>(`/community/themes/${encodeURIComponent(slug)}`)).data),
);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const theme = await themeFor(slug);
  // Not found, or no answer in time: the page writes no tags until it has a theme, and neither does this.
  return theme.status === 'found' ? buildEntityHead(themeEntityMeta(theme.data)).metadata : {};
}

export default function ThemeRoute() {
  return <ThemeView />;
}
