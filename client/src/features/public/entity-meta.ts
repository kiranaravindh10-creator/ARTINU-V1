import { GALLERY_CATEGORY_LABELS } from '@artinu/shared';
import type { EntityMetaProps } from '@/components/seo/EntityMeta';
import { resizedUpload } from '@/lib/imageOptimization';
import { absoluteUrl, clampDescription, instagramUrl, ORGANIZATION_ID, SITE_URL } from '@/lib/seo';

/*
  What each public record page says about itself in <head>: title, description,
  share image, structured data.

  These lived inline in the pages, computed after the record loaded and handed
  to <EntityMeta>. They are here so the page and the server (generateMetadata,
  migration stage 2) build them with one function from one record: the tags a
  crawler reads in the HTML are the tags the app writes once it runs. Moved
  verbatim - the comments below are the pages' own.
*/

type CatalogService = typeof import('@/services/catalog.service')['catalogService'];
type CommunityService = typeof import('@/services/community.service')['communityService'];

export type ArtworkRecord = Awaited<ReturnType<CatalogService['artwork']>>;
export type ArtistRecord = Awaited<ReturnType<CatalogService['artist']>>;
export type LocationRecord = Awaited<ReturnType<CommunityService['location']>>;

/** ArtworkDetailPage: one photograph. */
export function artworkEntityMeta(artwork: ArtworkRecord): EntityMetaProps {
  /*
    These pages carried `noindex` until now, so none of this existed. Each one
    is a distinct photograph with a title, a photographer and often a place —
    exactly the sort of page that answers a long-tail search the homepage never
    will.

    Every value comes from the artwork record. `creator` links the photograph to
    the photographer's own page, which is the relationship Google needs to treat
    them as connected entities rather than two unrelated URLs.
  */
  const artworkPath = `/gallery/${artwork.id}`;
  const credit = `${artwork.title} by ${artwork.artist.name}`;
  const artworkTitle = `${credit} | ARTINU`;
  // Whichever text is used, the snippet names the photograph and the photographer.
  const artworkDescription = clampDescription(
    artwork.description?.trim()
      ? `${credit}. ${artwork.description.trim()}`
      : `"${artwork.title}", a ${GALLERY_CATEGORY_LABELS[artwork.category] ?? artwork.category} ` +
          `photograph by ${artwork.artist.name}${artwork.location ? ` shot in ${artwork.location}` : ''}. ` +
          `Printed, framed and installed by ARTINU for cafés, restaurants and offices in Bengaluru.`,
  );
  const artistUrl = `${SITE_URL}/artists/${artwork.artist.slug}`;

  const artworkJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ImageObject',
    name: artwork.title,
    contentUrl: artwork.imageUrl,
    ...(artwork.thumbnailUrl ? { thumbnailUrl: artwork.thumbnailUrl } : {}),
    url: `${SITE_URL}${artworkPath}`,
    ...(artwork.description ? { description: artwork.description } : {}),
    ...(artwork.width ? { width: artwork.width } : {}),
    ...(artwork.height ? { height: artwork.height } : {}),
    ...(artwork.location ? { contentLocation: { '@type': 'Place', name: artwork.location } } : {}),
    ...(artwork.tags?.length ? { keywords: artwork.tags.join(', ') } : {}),
    // The same id as the Person on the photographer's own page, so the two are one entity.
    creator: {
      '@type': 'Person',
      '@id': `${artistUrl}#person`,
      name: artwork.artist.name,
      url: artistUrl,
    },
    // The credit line Google Images shows beside the photograph.
    creditText: artwork.artist.name,
    // The photographer keeps copyright; ARTINU licenses and installs the print.
    copyrightHolder: { '@type': 'Person', name: artwork.artist.name },
    provider: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: 'ARTINU', url: SITE_URL },
  };

  return {
    title: artworkTitle,
    description: artworkDescription,
    path: artworkPath,
    /* WhatsApp and Facebook refuse preview images past a few megabytes,
       so a shared photograph must unfurl from a resized copy. */
    image: resizedUpload(artwork.imageUrl, 1200),
    imageAlt: credit,
    jsonLd: artworkJsonLd,
    ogType: 'article',
    breadcrumbs: [
      { name: 'Home', url: SITE_URL },
      { name: 'Gallery', url: `${SITE_URL}/gallery` },
      { name: artwork.title, url: `${SITE_URL}${artworkPath}` },
    ],
  };
}

/** ArtistProfilePage: one photographer. */
export function artistEntityMeta(artist: ArtistRecord): EntityMetaProps {
  /*
    Real metadata and Person schema, now that the profile has actually loaded.
    Until this ran, every photographer page shared a title built from the URL
    slug ("vk — Photographer on ARTINU") and carried no entity markup at all,
    so Google had nothing connecting the page to a named person, their city or
    their work.

    Every field below comes from the profile. Nothing is invented: a
    photographer with no bio, city or links simply contributes fewer fields.
  */
  const artistPath = `/artists/${artist.slug}`;
  const artistLocation = [artist.city, artist.country].filter(Boolean).join(', ');
  const photographyBy = `Photography by ${artist.name}${artistLocation ? ` from ${artistLocation}` : ''} on ARTINU`;
  // The bio alone never said whose page this was, or where.
  const artistMetaDescription = clampDescription(
    artist.bio?.trim()
      ? `${photographyBy}. ${artist.bio.trim()}`
      : `${photographyBy}, curated for cafés, restaurants and offices in Bengaluru.`,
  );
  // sameAs is a claim of ownership, so only links the photographer gave us,
  // and only in a form that is actually a URL (a bare "@handle" is not).
  const profileLinks = [absoluteUrl(artist.website), instagramUrl(artist.instagram)].filter(
    (link): link is string => Boolean(link),
  );

  const artistJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Person',
      // Artwork pages name the same id as their creator, linking the two.
      '@id': `${SITE_URL}${artistPath}#person`,
      name: artist.name,
      url: `${SITE_URL}${artistPath}`,
      jobTitle: 'Photographer',
      ...(artist.bio ? { description: artist.bio } : {}),
      ...(artist.avatarUrl ? { image: artist.avatarUrl } : {}),
      ...(artist.genres?.length ? { knowsAbout: artist.genres } : {}),
      ...(artistLocation
        ? { homeLocation: { '@type': 'Place', name: artistLocation } }
        : {}),
      ...(profileLinks.length ? { sameAs: profileLinks } : {}),
      // A member of the ARTINU community, not an employee: `worksFor` claimed
      // a job for every photographer with a profile.
      memberOf: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: 'ARTINU', url: SITE_URL },
    },
  };

  return {
    title: `${artist.name} - Photographer${artist.city ? `, ${artist.city}` : ''} | ARTINU`,
    description: artistMetaDescription,
    path: artistPath,
    image: artist.coverUrl || artist.avatarUrl,
    imageAlt: `Photography by ${artist.name}`,
    jsonLd: artistJsonLd,
    ogType: 'profile',
    breadcrumbs: [
      { name: 'Home', url: SITE_URL },
      { name: 'Artists', url: `${SITE_URL}/artists` },
      { name: artist.name, url: `${SITE_URL}${artistPath}` },
    ],
  };
}

/** SpaceLocationPage: one ARTINU space. */
export function locationEntityMeta(data: LocationRecord): EntityMetaProps {
  const address = locationAddress(data);
  return {
    title: `${data.name} - ARTINU in Spaces | ARTINU`,
    description: `ARTINU photographs at ${data.name}, ${address}.`,
    path: `/in-spaces/${data.slug}`,
    image: data.coverUrl,
    breadcrumbs: [
      { name: 'Home', url: SITE_URL },
      { name: 'ARTINU in Spaces', url: `${SITE_URL}/in-spaces` },
      { name: data.name, url: `${SITE_URL}/in-spaces/${data.slug}` },
    ],
  };
}

/** A space's address on one line, as the page shows it. */
export function locationAddress(data: LocationRecord): string {
  return [data.addressLine1, data.addressLine2, data.city, [data.state, data.pin].filter(Boolean).join(' '), data.country]
    .filter(Boolean)
    .join(', ');
}

/** ArtinuInSpacesPage. */
export const IN_SPACES_ENTITY_META: EntityMetaProps = {
  title: 'ARTINU in Spaces - photographs on real walls | ARTINU',
  description:
    'The cafés, restaurants, offices, homes and hotels where ARTINU photographs hang, with the photographer behind every frame.',
  path: '/in-spaces',
  breadcrumbs: [
    { name: 'Home', url: SITE_URL },
    { name: 'ARTINU in Spaces', url: `${SITE_URL}/in-spaces` },
  ],
};
