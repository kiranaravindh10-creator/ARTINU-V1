import type { CommunityPost, CommunityThemeDetail } from '@artinu/shared';
import type { EntityMetaProps } from '@/components/seo';

/*
  What each community page writes in the <head>, in one place.

  The pages render <EntityMeta {...these} />, and their Next.js routes
  (src/app/(community)) build the same tags from the same values on the
  server, so a crawler reading the HTML gets what a browser running the page
  ends up with. Moved here unchanged from the pages (migration stage 3).

  The community has no MetaTags around it - CommunityLayout never rendered
  one - so these tags are the whole head: no robots tag, no og:locale. See
  buildEntityHead in lib/page-head.tsx.
*/

export const COMMUNITY_FEED_META: EntityMetaProps = {
  title: 'Community | ARTINU',
  description: "Photographs from ARTINU's photographers - appreciate the ones that move you.",
  path: '/community',
};

export const DISCOVER_META: EntityMetaProps = {
  title: 'Discover photographers | ARTINU',
  description: 'Find ARTINU photographers by city, by what they shoot, or by name - and follow their work.',
  path: '/community/discover',
};

export const EXPLORE_META: EntityMetaProps = {
  title: 'Explore Through Frames | ARTINU',
  description: "A map of where ARTINU's photographs were taken, and the cafés, offices and homes where they hang.",
  path: '/community/explore',
};

/** Its canonical is /in-spaces, the public page with the same gallery. */
export const COMMUNITY_SPACES_META: EntityMetaProps = {
  title: 'ARTINU in Spaces | ARTINU',
  description: 'Where ARTINU photographs hang: cafés, offices, homes and hotels.',
  path: '/in-spaces',
};

export const THEMES_META: EntityMetaProps = {
  title: 'Weekly photography themes | ARTINU',
  description: 'A new theme to shoot for, every week. Enter your photographs and see what the community makes of it.',
  path: '/community/themes',
};

export const SAVED_META: EntityMetaProps = {
  title: 'Collections | ARTINU',
  description: 'The photographs you saved.',
  path: '/community/saved',
};

export const ACTIVITY_META: EntityMetaProps = {
  title: 'My activity | ARTINU',
  description: 'Your appreciations, comments, follows and theme entries.',
  path: '/community/activity',
};

/** A photograph's own page in the community. */
export function communityPostEntityMeta(post: CommunityPost): EntityMetaProps {
  return {
    title: `${post.title} by ${post.artist.name} | ARTINU`,
    description: post.caption ?? `A photograph by ${post.artist.name} in the ARTINU community.`,
    path: `/community/p/${post.id}`,
    image: post.imageUrl,
    imageAlt: post.title,
    ogType: 'article',
  };
}

/** A weekly theme's page. */
export function themeEntityMeta(theme: CommunityThemeDetail): EntityMetaProps {
  return {
    title: `${theme.title} - weekly theme | ARTINU`,
    description: theme.description ?? `ARTINU photography theme: ${theme.title}.`,
    path: `/community/themes/${theme.slug}`,
    image: theme.coverUrl,
  };
}
