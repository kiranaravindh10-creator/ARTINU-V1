import type { Metadata } from 'next';
import type { EntityMetaProps } from '@/components/seo/EntityMeta';
import { buildBreadcrumbs, DEFAULT_SEO, generateCanonical, getPageSEO, SITE_NAME } from '@/lib/seo';

/*
  A public page's <head>, written by the server (migration stage 2).

  In the single-page app these tags were written in the browser, after the
  page had rendered, by two components:

    - MetaTags, in PublicLayout, from the URL alone (lib/seo.ts);
    - EntityMeta, on the pages about one photograph, photographer or space,
      once that record had loaded - and while it was mounted MetaTags stood
      down from every tag the two share.

  This produces the same tags, from the same functions and the same records,
  as Next.js metadata plus the JSON-LD blocks, so a crawler reading the HTML
  gets what a browser running the app ended up with. Keep it in step with
  components/seo/MetaTags.tsx and EntityMeta.tsx: they are still what writes
  the head for every screen the single-page app serves.
*/

export interface PageHead {
  metadata: Metadata;
  /** Structured data blocks, in the order the app wrote them. */
  jsonLd: unknown[];
}

export function buildPageHead(
  pathname: string,
  options: {
    /** The page's EntityMeta, when it has a record to describe. */
    entity?: EntityMetaProps | null;
    /** The page's NoIndex: a record that was not found. */
    noindex?: boolean;
  } = {},
): PageHead {
  const { entity = null, noindex = false } = options;
  const seo = getPageSEO(pathname);

  // ── MetaTags ──
  const canonicalUrl = seo.canonical || generateCanonical(pathname);
  const absoluteCanonical = canonicalUrl.startsWith('http') ? canonicalUrl : generateCanonical(canonicalUrl);
  const ogImage = seo.ogImage ?? DEFAULT_SEO.ogImage!;
  const twitterImage = seo.twitterImage ?? DEFAULT_SEO.twitterImage!;
  // Written exactly as MetaTags writes it ("index,follow"); Next.js's own
  // `robots` field formats it differently.
  const other: Record<string, string> = {
    robots: `${seo.noindex || noindex ? 'noindex' : 'index'},${seo.nofollow ? 'nofollow' : 'follow'}`,
  };

  const jsonLd: unknown[] = [];
  const pageJsonLd = Array.isArray(seo.jsonLd) ? seo.jsonLd : [seo.jsonLd].filter(Boolean);
  if (pageJsonLd.length > 0) jsonLd.push(pageJsonLd.length === 1 ? pageJsonLd[0] : pageJsonLd);
  if (seo.breadcrumbs) jsonLd.push(buildBreadcrumbs(seo.breadcrumbs));

  if (!entity) {
    return {
      metadata: {
        title: seo.title,
        description: seo.description,
        alternates: { canonical: absoluteCanonical },
        openGraph: {
          title: seo.ogTitle || seo.title,
          description: seo.ogDescription || seo.description,
          url: absoluteCanonical,
          type: seo.ogType || 'website',
          siteName: 'ARTINU',
          locale: 'en_IN',
          images: [
            {
              url: ogImage.url,
              width: ogImage.width || 1200,
              height: ogImage.height || 630,
              alt: ogImage.alt || seo.title,
            },
          ],
        },
        twitter: {
          card: seo.twitterCard || 'summary_large_image',
          title: seo.twitterTitle || seo.ogTitle || seo.title,
          description: seo.twitterDescription || seo.ogDescription || seo.description,
          images: [{ url: twitterImage.url, alt: twitterImage.alt || seo.title }],
        },
        other,
      },
      jsonLd,
    };
  }

  // ── EntityMeta, with MetaTags standing down from the tags they share ──
  const canonical = generateCanonical(entity.path);
  // Falling back to the site card is better than a share with no image at all.
  const imageUrl = entity.image || DEFAULT_SEO.ogImage!.url;
  const alt = entity.imageAlt || entity.title;
  if (entity.jsonLd) jsonLd.push(entity.jsonLd);
  else other['artinu:entity'] = 'true';
  if (entity.breadcrumbs && entity.breadcrumbs.length > 1) jsonLd.push(buildBreadcrumbs(entity.breadcrumbs));

  return {
    metadata: {
      title: entity.title,
      description: entity.description,
      alternates: { canonical },
      openGraph: {
        title: entity.title,
        description: entity.description,
        url: canonical,
        type: entity.ogType ?? 'website',
        siteName: SITE_NAME,
        // MetaTags writes og:locale on every page, claimed or not.
        locale: 'en_IN',
        images: [{ url: imageUrl, alt }],
      },
      twitter: {
        card: 'summary_large_image',
        title: entity.title,
        description: entity.description,
        images: [{ url: imageUrl, alt }],
      },
      other,
    },
    jsonLd,
  };
}

/**
 * A community page's <head> (migration stage 3): EntityMeta's tags and
 * nothing else.
 *
 * The community is not inside PublicLayout, so no MetaTags ever ran there and
 * its pages' heads were EntityMeta alone - unlike a public page's, which also
 * carries MetaTags's robots tag, og:locale and the route's structured data
 * (buildPageHead above). Keep it in step with components/seo/EntityMeta.tsx.
 */
export function buildEntityHead(entity: EntityMetaProps): PageHead {
  const canonical = generateCanonical(entity.path);
  const imageUrl = entity.image || DEFAULT_SEO.ogImage!.url;
  const alt = entity.imageAlt || entity.title;
  const jsonLd: unknown[] = [];
  const other: Record<string, string> = {};
  if (entity.jsonLd) jsonLd.push(entity.jsonLd);
  else other['artinu:entity'] = 'true';
  if (entity.breadcrumbs && entity.breadcrumbs.length > 1) jsonLd.push(buildBreadcrumbs(entity.breadcrumbs));

  return {
    metadata: {
      title: entity.title,
      description: entity.description,
      alternates: { canonical },
      openGraph: {
        title: entity.title,
        description: entity.description,
        url: canonical,
        type: entity.ogType ?? 'website',
        siteName: SITE_NAME,
        images: [{ url: imageUrl, alt }],
      },
      twitter: {
        card: 'summary_large_image',
        title: entity.title,
        description: entity.description,
        images: [{ url: imageUrl, alt }],
      },
      other,
    },
    jsonLd,
  };
}

/**
 * The structured data blocks, as <script type="application/ld+json">.
 *
 * Photographers write titles, stories and bios; "<" is escaped so no text in
 * them can close the script element. JSON.parse reads < as "<", so the
 * data is unchanged.
 */
export function JsonLd({ data }: { data: unknown[] }) {
  return (
    <>
      {data.map((block, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block).replace(/</g, '\\u003c') }}
        />
      ))}
    </>
  );
}
