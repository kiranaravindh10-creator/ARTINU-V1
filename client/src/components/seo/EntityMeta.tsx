import { Helmet } from 'react-helmet-async';
import { buildBreadcrumbs, generateCanonical, SITE_NAME, DEFAULT_SEO, type BreadcrumbItem } from '@/lib/seo';
import { useClaimEntityMeta } from './entityClaim';
import { useHeadOwner } from './head-owner';

/**
 * Per-entity metadata for pages whose subject is only known after a request.
 *
 * `MetaTags` in PublicLayout can only see the URL, so a photographer page had
 * to guess its own title from the slug and an artwork page could say nothing at
 * all about the photograph. This renders a second <Helmet> once the data has
 * loaded. This version of react-helmet-async does not collapse two tags
 * with the same property, so rather than relying on it, mounting this claims
 * ownership and MetaTags stops writing the tags they share.
 *
 * Nothing here renders to the page. It writes to <head> only.
 */
export interface EntityMetaProps {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  imageAlt?: string;
  jsonLd?: Record<string, unknown> | null;
  /** MetaTags stands down from og:type too, so without this the page had none. */
  ogType?: 'website' | 'article' | 'profile';
  /** The trail to this page, Home first, written as BreadcrumbList structured data. */
  breadcrumbs?: BreadcrumbItem[];
}

export function EntityMeta({
  title,
  description,
  path,
  image,
  imageAlt,
  jsonLd,
  ogType = 'website',
  breadcrumbs,
}: EntityMetaProps) {
  // Tells the route-level MetaTags to stand down; see ./entityClaim.
  useClaimEntityMeta();
  const headOwner = useHeadOwner();

  // A page Next.js renders has these tags in its HTML already; see ./head-owner.
  if (headOwner === 'next') return null;

  const canonical = generateCanonical(path);
  // Falling back to the site card is better than a share with no image at all.
  const imageUrl = image || DEFAULT_SEO.ogImage!.url;
  const alt = imageAlt || title;

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />

      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:type" content={ogType} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:image" content={imageUrl} />
      <meta property="og:image:alt" content={alt} />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={imageUrl} />
      <meta name="twitter:image:alt" content={alt} />

      {jsonLd ? (
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      ) : (
        <meta name="artinu:entity" content="true" />
      )}
      {breadcrumbs && breadcrumbs.length > 1 && (
        <script type="application/ld+json">{JSON.stringify(buildBreadcrumbs(breadcrumbs))}</script>
      )}
    </Helmet>
  );
}
