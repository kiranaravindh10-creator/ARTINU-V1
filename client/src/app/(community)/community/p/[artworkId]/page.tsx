import type { CommunityPost } from '@artinu/shared';
import type { Metadata } from 'next';
import { cache } from 'react';
import { communityPostEntityMeta } from '@/features/community/entity-meta';
import { api } from '@/lib/api';
import { buildEntityHead } from '@/lib/page-head';
import { lookup } from '@/lib/server-prefetch';
import PostView from './view';

/*
  One photograph in the community - the address the share button copies.

  Its title, caption and the photograph itself are in the HTML's <head>, the
  tags CommunityPostPage writes once it has loaded, so WhatsApp, Instagram, X
  and the rest - which read the HTML and run no JavaScript - preview the
  photograph. The page body loads in the browser, as it always did: it shows
  whether this visitor has appreciated or saved the photograph and follows its
  photographer, which the API answers per visitor.

  Rendered on first request and cached for five minutes, like the gallery's
  photograph pages.
*/
export const revalidate = 300;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ artworkId: string }> };

/*
  The photograph as an anonymous reader gets it, for the <head> only.
  Requested directly rather than through communityService.post, which also
  sends the browser's visitor id: the server is not a visitor.
*/
const postFor = cache((id: string) =>
  lookup(async () => (await api.get<CommunityPost>(`/community/posts/${encodeURIComponent(id)}`)).data),
);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { artworkId } = await params;
  const post = await postFor(artworkId);
  // Not found, or no answer in time: the page writes no tags until it has a photograph, and neither does this.
  return post.status === 'found' ? buildEntityHead(communityPostEntityMeta(post.data)).metadata : {};
}

export default function CommunityPostRoute() {
  return <PostView />;
}
