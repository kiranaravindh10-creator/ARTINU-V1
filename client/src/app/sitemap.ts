import type { MetadataRoute } from 'next';

/*
  sitemap.xml, served by Next.js (migration stage 2).

  A port of scripts/generate-sitemap.mjs, which wrote it into the static build
  at deploy time; see that file for the reasoning behind every rule here, all
  of which are kept:

    - only URLs that should be indexed: /legal/*, /join/submitted and anything
      behind sign-in are noindex or disallowed (lib/seo.ts, public/robots.txt);
    - photographers and photographs from the same public list endpoints the
      gallery reads, so nothing the site cannot show can appear;
    - the API is woken first and every request retried; if it still cannot be
      reached, the static routes are served - never a failed sitemap;
    - `lastmod` is a real date or absent, never the build date;
    - image entries for every photograph.

  Which API: SITEMAP_API when set (an empty value means static routes only),
  otherwise the production API on Vercel, otherwise none - as before.

  Built with the site, then re-generated at most once an hour, so a new
  photograph no longer waits for the next deploy to be listed.

  ── Time ────────────────────────────────────────────────────────────────────

  The script could wait 90 seconds for the API to wake. Next.js gives a page
  60 seconds to generate at build time, and fails the build after three tries,
  so here the whole generation - waking included - is held to 50 seconds.
  When the API has not woken by then the static routes are written, as the
  script did, and the next hourly regeneration fills in the rest.
*/
export const revalidate = 3600;
export const maxDuration = 60;

const SITE_URL = 'https://www.artinu.in';
const PRODUCTION_API = 'https://artinu-v1.onrender.com/api';

// An explicit SITEMAP_API always wins, including an empty one.
const API = (process.env.SITEMAP_API ?? (process.env.VERCEL ? PRODUCTION_API : '')).trim().replace(/\/+$/, '');

/** Google and Bing ignore changefreq and priority, so only the locations are listed. */
const STATIC_ROUTES = ['/', '/spaces', '/gallery', '/artists', '/about', '/in-spaces', '/lets-talk', '/join', '/join/apply', '/help'];

/** The sitemap protocol's ceiling for a single file. */
const MAX_URLS = 50_000;
/** The whole generation, waking the API included (see Time above). */
const BUDGET_MS = 50_000;
/** How long to wait for a sleeping API to wake before giving up on it. */
const WAKE_BUDGET_MS = 35_000;

interface Entry {
  path: string;
  lastmod: number | null;
  image?: string | null;
  kind?: 'artwork' | 'artist' | 'location';
}

interface ArtworkRow {
  id?: string;
  status?: string;
  updatedAt?: string;
  reviewedAt?: string;
  createdAt?: string;
  artistId?: string;
  artist?: { id?: string };
  imageUrl?: unknown;
}

interface ArtistRow {
  id?: string;
  slug?: string;
  artworkCount?: number;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** XML escaping: Next.js writes these values into the document as they are. */
const esc = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The newest of several timestamps, never later than now; null if none is a date. */
function newest(...values: unknown[]): number | null {
  let best: number | null = null;
  for (const value of values) {
    const time = typeof value === 'string' ? Date.parse(value) : NaN;
    if (Number.isFinite(time) && (best === null || time > best)) best = time;
  }
  return best === null ? null : Math.min(best, Date.now());
}

/*
  Plain fetch, no `cache` option: `cache: 'no-store'` would declare this route
  dynamic, which Next.js signals by throwing - and a retry loop that catches
  errors would swallow that signal and spin until the time ran out. The route's
  own `revalidate` decides how often this runs.
*/
let deadline = 0;
const remaining = () => deadline - Date.now();

async function wakeApi(): Promise<boolean> {
  const wakeBy = Date.now() + WAKE_BUDGET_MS;
  while (Date.now() < wakeBy) {
    try {
      const res = await fetch(`${API}/health`, { signal: AbortSignal.timeout(Math.max(1, Math.min(15_000, wakeBy - Date.now()))) });
      if (res.ok) return true;
    } catch {
      // Still asleep, or unreachable — try again until the budget runs out.
    }
    await sleep(Math.min(5_000, Math.max(0, wakeBy - Date.now())));
  }
  return false;
}

async function fetchJson(path: string, attempts = 3): Promise<unknown> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (remaining() <= 0) return null;
    try {
      const res = await fetch(`${API}${path}`, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(Math.max(1, Math.min(15_000, remaining()))),
      });
      if (res.ok) return await res.json();
      // A 4xx will be the same on the next attempt; only a busy or failing server is worth retrying.
      if (res.status < 500 && res.status !== 429) return null;
    } catch {
      // Timed out or dropped: retried below.
    }
    if (attempt < attempts) await sleep(Math.min(2_000 * attempt, Math.max(0, remaining())));
  }
  return null;
}

/**
 * Walks a paginated endpoint. pageSize is capped at 60 by the shared schema,
 * and asking for more returns 422 rather than clamping.
 */
async function fetchAll<T>(path: string, cap = 5_000): Promise<{ rows: T[]; complete: boolean }> {
  const rows: T[] = [];
  for (let page = 1; rows.length < cap; page += 1) {
    const sep = path.includes('?') ? '&' : '?';
    const body = (await fetchJson(`${path}${sep}page=${page}&pageSize=60`)) as
      | { items?: T[]; totalPages?: number }
      | T[]
      | null;
    if (!body) return { rows, complete: false };
    const batch = Array.isArray(body) ? body : (body.items ?? []);
    rows.push(...batch);
    const totalPages = Array.isArray(body) ? undefined : body.totalPages;
    if (!batch.length || batch.length < 60 || (totalPages && page >= totalPages)) break;
  }
  return { rows, complete: true };
}

async function dynamicEntries(): Promise<Entry[]> {
  if (!API || !(await wakeApi())) return [];

  const artists = await fetchAll<ArtistRow>('/users/artists');
  const artworks = await fetchAll<ArtworkRow>('/artworks');

  // Defensive: the endpoints already filter, but nothing unpublished may slip in here.
  const published = artworks.rows.filter((artwork) => artwork?.id && (!artwork.status || artwork.status === 'approved'));

  const lastByArtist = new Map<string, number>();
  const artworkEntries: Entry[] = published.map((artwork) => {
    const lastmod = newest(artwork.updatedAt, artwork.reviewedAt, artwork.createdAt);
    const artistId = artwork.artistId ?? artwork.artist?.id;
    if (artistId && lastmod !== null) {
      lastByArtist.set(artistId, Math.max(lastByArtist.get(artistId) ?? 0, lastmod));
    }
    const image =
      typeof artwork.imageUrl === 'string' && /^https?:\/\//i.test(artwork.imageUrl) ? artwork.imageUrl : null;
    return { path: `/gallery/${encodeURIComponent(artwork.id!)}`, lastmod, image, kind: 'artwork' };
  });

  const artistEntries: Entry[] = artists.rows
    .filter((artist) => artist?.slug && artist.artworkCount !== 0)
    .map((artist) => ({
      path: `/artists/${encodeURIComponent(artist.slug!)}`,
      lastmod: (artist.id && lastByArtist.get(artist.id)) || null,
      kind: 'artist',
    }));

  // The places showing ARTINU work (ARTINU in Spaces), each with a page of its own.
  const inSpaces = (await fetchJson('/community/in-spaces')) as { locations?: { slug?: string }[] } | null;
  const locationEntries: Entry[] = (inSpaces?.locations ?? [])
    .filter((location) => typeof location?.slug === 'string' && location.slug)
    .map((location) => ({ path: `/in-spaces/${encodeURIComponent(location.slug!)}`, lastmod: null, kind: 'location' }));

  return [...artistEntries, ...artworkEntries, ...locationEntries];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  deadline = Date.now() + BUDGET_MS;
  let dynamic: Entry[] = [];
  try {
    dynamic = await dynamicEntries();
  } catch {
    dynamic = [];
  }

  const newestOf = (kind: Entry['kind']) =>
    dynamic
      .filter((entry) => entry.kind === kind && entry.lastmod !== null)
      .reduce<number | null>((best, entry) => Math.max(best ?? 0, entry.lastmod!), null);

  // The two index pages change whenever what they list changes.
  const indexLastmod: Record<string, number | null> = { '/gallery': newestOf('artwork'), '/artists': newestOf('artist') };

  const seen = new Set<string>();
  return [...STATIC_ROUTES.map((path) => ({ path, lastmod: indexLastmod[path] ?? null }) as Entry), ...dynamic]
    .filter((entry) => !seen.has(entry.path) && Boolean(seen.add(entry.path)))
    .slice(0, MAX_URLS)
    .map((entry) => ({
      url: esc(`${SITE_URL}${entry.path}`),
      ...(entry.lastmod !== null ? { lastModified: new Date(entry.lastmod).toISOString() } : {}),
      // Image entries let Google Images find work that only renders after JavaScript runs.
      ...(entry.image ? { images: [esc(entry.image)] } : {}),
    }));
}
