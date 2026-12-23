import { unsplash, seededPhoto } from '@artinu/shared';
import { BLUR, WIDTHS, generatedNameFor } from '@/lib/generated-images';

export interface ImageSize {
  width: number;
  height: number;
  suffix: string;
}

export const HERO_SIZES: ImageSize[] = [
  { width: 480, height: 270, suffix: '480w' },
  { width: 768, height: 432, suffix: '768w' },
  { width: 1024, height: 576, suffix: '1024w' },
  { width: 1440, height: 810, suffix: '1440w' },
  { width: 1920, height: 1080, suffix: '1920w' },
  { width: 2560, height: 1440, suffix: '2560w' },
];

export const THUMBNAIL_SIZES: ImageSize[] = [
  { width: 160, height: 90, suffix: '160w' },
  { width: 320, height: 180, suffix: '320w' },
  { width: 480, height: 270, suffix: '480w' },
  { width: 640, height: 360, suffix: '640w' },
];

export function buildUnsplashSrcSet(
  baseId: string,
  sizes: ImageSize[],
  quality = 80
): string {
  return sizes
    .map(({ width, height, suffix }) => {
      const url = `https://images.unsplash.com/photo-${baseId}?auto=format&fit=crop&w=${width}&h=${height}&q=${quality}`;
      return `${url} ${suffix}`;
    })
    .join(', ');
}

export function buildSeededSrcSet(
  seed: string,
  sizes: ImageSize[],
  quality = 80
): string {
  return sizes
    .map(({ width, height, suffix }) => {
      const url = `https://picsum.photos/seed/${encodeURIComponent(seed)}/${width}/${height}?quality=${quality}&auto=format`;
      return `${url} ${suffix}`;
    })
    .join(', ');
}

/*
  SUPABASE STORAGE RESIZES ON REQUEST, AND UNTIL NOW NOTHING ASKED IT TO.

  Every photograph a member uploads lands in Supabase Storage and is served
  straight from `/storage/v1/object/public/…` — the original file, byte for
  byte. Measured on the live gallery: the first seven tiles alone are 17 MB, and
  a full page of twenty-four is roughly 62 MB, to draw images about 324px wide.
  That is the whole of "the gallery is slow", and it is a bytes problem, so no
  amount of lazy-loading or caching touches it.

  Swapping `/object/public/` for `/render/image/public/` and adding a width
  turns the same file into a resized one. Measured on a real 3.4 MB PNG upload:

      original            3,522,426 bytes
      render, width=800     339,270 bytes   (WebP)     ~10x smaller
      render, width=1600    403,398 bytes   (WebP)

  WebP is negotiated from the browser's Accept header, which every browser
  ARTINU supports sends, so no format parameter is needed.

  ── How this relates to the stored variants ────────────────────────────────

  `buildVariantSrcSet` (shared/src/media.ts) is still the better answer and
  still wins when an artwork has variants: those are generated once at upload
  and served as plain files. Supabase charges per transformation, so this path
  costs money per unique size served, where stored variants do not.

  This exists because it needs no migration and no backfill — it makes all 53
  photographs already in the database fast today, and it keeps working for any
  upload whose resize did not run.

  NOTE: image transformations are a paid Supabase feature. If the plan is
  downgraded these URLs stop resolving, which is why `looksLikeSupabaseStorage`
  is deliberately narrow and everything else falls through to the original.

  ── Why every resize says `resize=contain` ─────────────────────────────────

  Given a width and no height, Supabase keeps the original height and CROPS to
  the width - its default mode is `cover`. Measured on the live files: a
  4608x2592 sunset asked for at width=400 came back 400x2592, the middle 9% of
  the frame, and a tile showed nothing but sky. Every photograph without stored
  variants was being cut down to a strip in the gallery, and every one wider
  than 1600px on its own page.

  `contain` fits the whole frame inside that box instead: the same request
  returns 400x225. Measured across portrait, landscape and square files it
  keeps the aspect ratio exactly and never enlarges - a 551px file asked for at
  800 comes back at 551.
*/
const SUPABASE_OBJECT = '/storage/v1/object/public/';
const SUPABASE_RENDER = '/storage/v1/render/image/public/';
const WHOLE_FRAME = 'resize=contain';

/** Widths served for a gallery tile. Matches the stored-variant widths. */
const SUPABASE_THUMB_WIDTHS = [400, 800, 1600];
const SUPABASE_HERO_WIDTHS = [640, 1024, 1440, 1920];

const looksLikeSupabaseStorage = (url: string) =>
  url.includes('.supabase.co') && url.includes(SUPABASE_OBJECT);

/*
  ── Stored variants are served as they are ─────────────────────────────────

  A photograph uploaded since 015_image_variants already has resized WebP
  copies in the thumbnails bucket, named <stem>-<width>.webp (400, 800 and
  1600 wide, never more than the original - image-variants.service.ts). Its
  imageUrl IS one of them. Sending that file through the resizer again asked
  Supabase to resize a 1600px WebP to 1600px: measured on a photograph's own
  page, five seconds before the picture appeared on a first visit, and one
  paid transformation per size for nothing.

  So a stored variant is never resized. Asked for a width it already
  satisfies, it is returned untouched; asked for less, the stored copy of the
  nearest standard width below is used. Every standard width under a stored
  one exists: a 1600px copy means the original was at least 1600px wide, so
  the 800 and 400 copies were written too.
*/
const STORED_VARIANT = /^(.*\/storage\/v1\/object\/public\/thumbnails\/.+)-(\d+)\.webp$/;
const STANDARD_VARIANT_WIDTHS = [400, 800, 1600] as const;

function storedVariant(url: string): { stem: string; width: number } | null {
  const match = STORED_VARIANT.exec(url.split('?')[0]);
  return match ? { stem: match[1], width: Number(match[2]) } : null;
}

/** The stored copy that best serves `width`, or the url itself. */
function storedVariantFor(url: string, width: number): string | null {
  const variant = storedVariant(url);
  if (!variant) return null;
  if (width >= variant.width) return url.split('?')[0];
  const smaller = STANDARD_VARIANT_WIDTHS.filter((w) => w <= width && w < variant.width);
  return smaller.length ? `${variant.stem}-${smaller[smaller.length - 1]}.webp` : url.split('?')[0];
}

/** A srcset of the stored copies, or '' when this is not a stored variant. */
function storedVariantSrcSet(url: string): string {
  const variant = storedVariant(url);
  if (!variant) return '';
  const widths = [...STANDARD_VARIANT_WIDTHS.filter((w) => w < variant.width), variant.width];
  return widths.map((w) => `${variant.stem}-${w}.webp ${w}w`).join(', ');
}

/**
 * The same object, asked for at a given width.
 *
 * Returns the url untouched when it is not a Supabase object. Without that
 * guard an Unsplash url - which already carries a query string - would come
 * back with a second "?" appended and resolve to nothing.
 */
export function supabaseResized(url: string, width: number, quality = 75): string {
  if (!looksLikeSupabaseStorage(url)) return url;
  const stored = storedVariantFor(url, width);
  if (stored) return stored;
  return `${url.replace(SUPABASE_OBJECT, SUPABASE_RENDER)}?width=${width}&quality=${quality}&${WHOLE_FRAME}`;
}

/**
 * A srcset of on-the-fly resizes, or '' when this is not a Supabase object.
 *
 * Widths above the source are harmless: Supabase clamps to the original rather
 * than upscaling, so the largest candidates simply resolve to the same pixels.
 */
export function buildSupabaseSrcSet(url: string, widths: number[]): string {
  if (!looksLikeSupabaseStorage(url)) return '';
  const stored = storedVariantSrcSet(url);
  if (stored) return stored;
  return widths.map((width) => `${supabaseResized(url, width)} ${width}w`).join(', ');
}

/**
 * srcSet for a photograph we generated ourselves, or '' if this is not one.
 *
 * Local files used to get no srcSet at all — the two builders below only knew
 * how to ask Unsplash and picsum to resize, because those services do it on
 * request. That meant the moment a stock photograph was replaced with a real
 * ARTINU one, every phone started downloading the desktop file. The widths come
 * from the generated manifest rather than a constant, so a srcSet can never
 * offer a file `npm run images` did not write.
 */
function buildGeneratedSrcSet(url: string): string {
  const name = generatedNameFor(url);
  if (!name) return '';
  return WIDTHS[name].map((width) => `/image/${name}-${width}.webp ${width}w`).join(', ');
}

/**
 * Photographs uploaded by artists.
 *
 * ── Why this exists ─────────────────────────────────────────────────────────
 *
 * An upload is stored exactly as the photographer sent it, and `thumbnailUrl`
 * points at that same file. Photographers send full-resolution work: measured
 * against the live gallery, page one was 47.8 MB across 24 photographs, the
 * largest of them 9.6 MB — around a hundred seconds on a normal 4G phone, for
 * one screen of thumbnails. The images were never broken; they had not
 * finished arriving.
 *
 * Supabase Storage will resize on request. Swapping `/object/` for
 * `/render/image/` and asking for a width turns that 9.6 MB into roughly 90 KB,
 * and the browser's own `Accept: image/webp` gets WebP back without asking.
 * Nothing is re-uploaded and no stored URL changes — the original stays exactly
 * where it is, which matters because it is the artist's file.
 */

/** Widths a photograph is actually displayed at, thumbnail through full view. */
const UPLOAD_WIDTHS = [320, 480, 640, 800, 1200, 1600] as const;

export function isSupabaseUpload(url: string): boolean {
  return typeof url === 'string' && url.includes(SUPABASE_OBJECT);
}

/**
 * The same photograph, at a sane size. Returns the URL untouched for anything
 * that is not a Supabase upload, so it is safe to call on any image.
 */
export function resizedUpload(url: string, width: number, quality = 72): string {
  if (!isSupabaseUpload(url)) return url;
  const stored = storedVariantFor(url, width);
  if (stored) return stored;
  const [base] = url.split('?');
  return `${base.replace(SUPABASE_OBJECT, SUPABASE_RENDER)}?width=${width}&quality=${quality}&${WHOLE_FRAME}`;
}

function buildUploadSrcSet(url: string, widths: readonly number[]): string {
  if (!isSupabaseUpload(url)) return '';
  const stored = storedVariantSrcSet(url);
  if (stored) return stored;
  return widths.map((width) => `${resizedUpload(url, width)} ${width}w`).join(', ');
}

export function buildHeroSrcSet(url: string): string {
  // Photographs shipped with the site: resized once at build time.
  const generated = buildGeneratedSrcSet(url);
  if (generated) return generated;

  const supabase = buildSupabaseSrcSet(url, SUPABASE_HERO_WIDTHS);
  if (supabase) return supabase;

  const upload = buildUploadSrcSet(url, UPLOAD_WIDTHS);
  if (upload) return upload;

  if (url.includes('unsplash.com')) {
    const match = url.match(/photo-([^?]+)/);
    if (match) {
      return buildUnsplashSrcSet(match[1], HERO_SIZES);
    }
  }
  if (url.includes('picsum.photos')) {
    const match = url.match(/seed\/([^\/]+)/);
    if (match) {
      return buildSeededSrcSet(decodeURIComponent(match[1]), HERO_SIZES);
    }
  }
  return '';
}

export function buildThumbnailSrcSet(url: string): string {
  const generated = buildGeneratedSrcSet(url);
  if (generated) return generated;

  const supabase = buildSupabaseSrcSet(url, SUPABASE_THUMB_WIDTHS);
  if (supabase) return supabase;

  // A gallery tile is at most a third of a wide viewport, so it never needs the
  // larger end of the range — but a retina phone at 100vw does need 800.
  const upload = buildUploadSrcSet(url, [320, 480, 640, 800]);
  if (upload) return upload;

  if (url.includes('unsplash.com')) {
    const match = url.match(/photo-([^?]+)/);
    if (match) {
      return buildUnsplashSrcSet(match[1], THUMBNAIL_SIZES);
    }
  }
  if (url.includes('picsum.photos')) {
    const match = url.match(/seed\/([^\/]+)/);
    if (match) {
      return buildSeededSrcSet(decodeURIComponent(match[1]), THUMBNAIL_SIZES);
    }
  }
  return '';
}

export function getUnsplashUrl(id: string, width: number, height: number, quality = 80): string {
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&h=${height}&q=${quality}`;
}

export function getSeededUrl(seed: string, width: number, height: number, quality = 80): string {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${width}/${height}?quality=${quality}&auto=format`;
}

export function getOptimizedUrl(url: string, width: number, height: number, quality = 80): string {
  if (url.includes('unsplash.com')) {
    const match = url.match(/photo-([^?]+)/);
    if (match) {
      return getUnsplashUrl(match[1], width, height, quality);
    }
  }
  if (url.includes('picsum.photos')) {
    const match = url.match(/seed\/([^\/]+)/);
    if (match) {
      return getSeededUrl(decodeURIComponent(match[1]), width, height, quality);
    }
  }
  return url;
}

/*
  `generateBlurPlaceholder` and its cache lived here: an async function that
  fetched a real 20x11 preview of each photograph to use as its placeholder.

/*
 * `generateBlurPlaceholder()` and its `blobToBase64()` helper were removed.
 *
 * It downloaded a small copy of a photograph over the network so it could show
 * a blurred version of it while the full photograph downloaded — two requests
 * to display one image, on a page whose problem was already the number of
 * requests. Nothing ever called it.
 *
 * Previews for our own photographs are baked at build time by
 * scripts/generate-images.mjs and inlined through `BLUR` below, which costs no
 * request at all.
 */

/**
 * The neutral placeholder, as a literal.
 *
 * ── What this replaces ──────────────────────────────────────────────────────
 *
 * `generateCssBlurPlaceholder()` used to create a <canvas>, get a 2d context,
 * paint a three-stop gradient and call `toDataURL('image/jpeg')` — a synchronous
 * raster encode on the main thread. `getBlurPlaceholderSync` called it on a
 * cache miss, and `Photo` calls `getBlurPlaceholderSync` during render, for
 * every photograph on the page. The homepage mounts dozens of them.
 *
 * The punchline is that the function took no arguments and had no randomness,
 * so all that work produced the same handful of bytes every single time. It is
 * a constant. It is now written as one.
 *
 * The gradient it drew is preserved — the same three stops (#1a1815 → #2a2620
 * → #1a1815) across the same 20×11, encoded once as a 70-byte WebP.
 */
const NEUTRAL_BLUR =
  'data:image/webp;base64,UklGRj4AAABXRUJQVlA4IDIAAADwAgCdASoUAAsAPrVInkmnJCKhMAgA4BaJZwC+SDLxQAD+8QwdNSp3dvZ78rM+yAAAAA==';

/**
 * url -> placeholder, so a photograph rendered on several pages resolves once.
 *
 * `Photo` calls `getBlurPlaceholderSync` during render and the homepage mounts
 * dozens of them, so the lookup below runs far more often than there are
 * distinct photographs.
 */
const BLUR_PLACEHOLDER_CACHE = new Map<string, string>();

/**
 * A blur preview for `url`, resolved without touching the network or the DOM.
 *
 * Photographs we generated carry a real 24px preview of themselves, so the
 * frame fills with roughly the right colours before the file arrives. Anything
 * else — Unsplash, picsum, a Firebase upload — gets the neutral tone, because
 * the alternative is a request we would be making purely to blur it.
 */
export function getBlurPlaceholderSync(url: string): string {
  const cached = BLUR_PLACEHOLDER_CACHE.get(url);
  if (cached) return cached;

  const name = generatedNameFor(url);
  const placeholder = (name && BLUR[name]) || NEUTRAL_BLUR;
  BLUR_PLACEHOLDER_CACHE.set(url, placeholder);
  return placeholder;
}

export function preloadImage(url: string, as = 'image', type = 'image/webp'): HTMLLinkElement {
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = as;
  link.href = url;
  link.type = type;
  return link;
}

export function preloadImages(urls: string[]): HTMLLinkElement[] {
  return urls.map((url) => preloadImage(url));
}

export function injectPreloadLinks(links: HTMLLinkElement[]): void {
  const head = document.head;
  links.forEach((link) => {
    if (!document.querySelector(`link[href="${link.href}"]`)) {
      head.appendChild(link);
    }
  });
}

export interface HeroImageConfig {
  src: string;
  alt: string;
  priority?: boolean;
  sizes?: string;
}

export function createHeroImageProps(config: HeroImageConfig, index: number): React.ImgHTMLAttributes<HTMLImageElement> {
  const isPriority = config.priority ?? index === 0;
  const srcSet = buildHeroSrcSet(config.src);
  const blurPlaceholder = getBlurPlaceholderSync(config.src);

  return {
    src: config.src,
    srcSet: srcSet || undefined,
    alt: config.alt,
    loading: isPriority ? 'eager' : 'lazy',
    decoding: isPriority ? 'sync' : 'async',
    fetchPriority: isPriority ? 'high' : 'low',
    sizes: config.sizes || '100vw',
    style: {
      backgroundImage: `url(${blurPlaceholder})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      minHeight: '100%',
      minWidth: '100%',
    } as React.CSSProperties,
  };
}