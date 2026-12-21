import type { ArtworkWithArtist, Paginated, SpaceInstallation } from '@artinu/shared';

/*
  The redesigned Gallery page with every published photograph in it.

  The designed page carries a hand-made list of 25 real ARTINU photographs:
  `const A` (title, photographer, place, photo ID, caption), `const F` (the
  filters: category, mood, colour, room, tags) and `const SLUG` (photographer
  page links), with images in public/rd/img. Those stay, and every other
  published photograph is added to them, mapped onto the same filters the page
  already offers, with its image from the catalogue. A curated photograph that
  is no longer published is left out of the grid.

  The grid opens NEWEST UPLOAD FIRST - top row first, left to right - so a new
  upload is the first thing on the page. The designed order is still there as
  "Curator's order" in Sort by.

  The catalogue is read on the server when the page is built and again at most
  every ten minutes (the route's revalidate). If the API cannot be reached the
  page is served exactly as designed, so it is never empty or broken.
*/

const PRODUCTION_API = 'https://artinu-v1.onrender.com/api';
const PAGE_SIZE = 60;
const MAX_PAGES = 10;

function apiBase(): string | null {
  const configured = [process.env.NEXT_PUBLIC_API_URL, process.env.SITEMAP_API].find((value) => value && /^https?:\/\//.test(value));
  if (configured) return configured.trim().replace(/\/+$/, '');
  return process.env.VERCEL ? PRODUCTION_API : null;
}

async function fetchCatalogue(): Promise<ArtworkWithArtist[] | null> {
  const base = apiBase();
  if (!base) return null;
  const all: ArtworkWithArtist[] = [];
  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const response = await fetch(`${base}/artworks?page=${page}&pageSize=${PAGE_SIZE}&sort=latest`, {
        // A sleeping free-tier API can take up to a minute to wake. This runs in
        // the background refresh, so nobody waits on it.
        signal: AbortSignal.timeout(60_000),
        next: { revalidate: 600 },
      });
      if (!response.ok) return all.length ? all : null;
      const data = (await response.json()) as Paginated<ArtworkWithArtist>;
      all.push(...(data.items ?? []));
      if (page >= (data.totalPages ?? 1)) break;
    }
    return all;
  } catch {
    return all.length ? all : null;
  }
}

/**
 * Where each photograph hangs now: ARTINU in Spaces' public list (active
 * installations in active spaces), as artwork id -> space names, newest first.
 * Marks on the cards only, so a failed read leaves the page without them
 * rather than failing it.
 */
async function fetchOnWall(): Promise<Map<string, string[]>> {
  const base = apiBase();
  const onWall = new Map<string, string[]>();
  if (!base) return onWall;
  try {
    const response = await fetch(`${base}/community/in-spaces`, { signal: AbortSignal.timeout(60_000), next: { revalidate: 600 } });
    if (!response.ok) return onWall;
    const data = (await response.json()) as { installations?: SpaceInstallation[] };
    for (const item of data.installations ?? []) {
      const names = onWall.get(item.artwork.id) ?? [];
      if (!names.includes(item.location.name)) names.push(item.location.name);
      onWall.set(item.artwork.id, names);
    }
  } catch {
    // No marks this time; the next refresh tries again.
  }
  return onWall;
}

const placeLabel = (names: string[]) => (names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0]!);

// The page's own filter vocabulary (its `const L`).
const ROOMS: Record<string, string> = { cafe: 'cafe', restaurant: 'cafe', retail: 'cafe', hotel: 'hotel', office: 'office', clinic: 'office', home_decor: 'home' };
const MOODS = ['warm', 'bright', 'serene', 'moody', 'dramatic', 'nostalgic'];
const COLORS = ['black', 'sienna', 'sand', 'stone', 'forest', 'indigo', 'multi'];

/** A photograph's resized copies, smallest first. */
function variantsOf(artwork: ArtworkWithArtist): (readonly [number, string])[] {
  return Object.entries(artwork.imageVariants ?? {})
    .map(([width, url]) => [Number.parseInt(width, 10), url] as const)
    .filter(([width, url]) => Number.isFinite(width) && Boolean(url))
    .sort((a, b) => a[0] - b[0]);
}

/** The large image the viewer draws (its 1024px texture): a ~1000px+ copy when there is one. */
function imageOf(artwork: ArtworkWithArtist): string {
  const variants = variantsOf(artwork);
  const fit = variants.find(([width]) => width >= 900) ?? variants[variants.length - 1];
  return fit?.[1] ?? artwork.imageUrl ?? artwork.thumbnailUrl;
}

/**
 * The small image for the cards, the wall and the tray. The page's own 25
 * photographs are 512px; the wall loads every photograph as the page opens, so
 * a 1600px copy here was the difference between a few MB and a few hundred.
 */
function tileOf(artwork: ArtworkWithArtist): string {
  const variants = variantsOf(artwork);
  const fit = variants.find(([width]) => width >= 400) ?? variants[variants.length - 1];
  return fit?.[1] ?? artwork.thumbnailUrl ?? artwork.imageUrl;
}

/**
 * The photographer's own words in full, for "The story" in the photo view: the
 * description, then the story when it adds something, paragraphs kept - as
 * the photograph's own page shows them. The short caption below is only for
 * the one-line places: the card drawn on the wall, and search.
 */
const fullStory = (artwork: ArtworkWithArtist) => {
  const parts = [artwork.description, artwork.story]
    .map((text) => (text ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim())
    .filter(Boolean);
  if (parts.length === 2 && (parts[0]!.includes(parts[1]!) || parts[1]!.includes(parts[0]!))) {
    return parts[0]!.length >= parts[1]!.length ? parts[0]! : parts[1]!;
  }
  return parts.join('\n\n');
};

const caption = (artwork: ArtworkWithArtist) => {
  const text = (artwork.description || artwork.story || '').replace(/\s+/g, ' ').trim();
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
};

/** JSON safe to place inside a <script>. */
const js = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/**
 * Adds the live catalogue to the designed gallery document. `live` is false
 * when the catalogue could not be read and the document is the designed one.
 */
export async function withLiveGallery(html: string): Promise<{ html: string; live: boolean }> {
  const anchors = ['window.ARTS=A;', 'const ORDER=Object.keys(F);', 'const SLUG={', 'const L={cat:{'];
  if (!anchors.every((anchor) => html.includes(anchor))) return { html, live: false };

  const [catalogue, onWall] = await Promise.all([fetchCatalogue(), fetchOnWall()]);
  if (!catalogue || catalogue.length === 0) return { html, live: false };

  // The curated photographs, by photo ID, as the page has them.
  const curated = new Map<string, string>();
  for (const match of html.matchAll(/'([a-z0-9-]+)':\["[^"]*","[^"]*","[^"]*","([A-Z]{2,5}\d{3,})"/g)) curated.set(match[2]!, match[1]!);

  const liveIds = new Set(catalogue.map((artwork) => artwork.photoId).filter(Boolean) as string[]);
  // A curated photograph no longer published leaves the grid - unless none of
  // the 25 is in this catalogue, which means it is not ARTINU's real one (a
  // test API with demo data), and the designed list stays whole.
  const missing = [...curated.entries()].filter(([photoId]) => !liveIds.has(photoId)).map(([, key]) => key);
  const retired = missing.length === curated.size ? [] : missing;

  const A: Record<string, [string, string, string, string, string]> = {};
  const F: Record<string, { cat: string[]; mood: string; color: string; room: string[]; tag: string[] }> = {};
  const IMG: Record<string, string> = {};
  const IMGL: Record<string, string> = {};
  const SLUG: Record<string, string> = {};
  const STORY: Record<string, string> = {};
  /** The photo view's large image for the hand-picked photographs, whose page images are 512px. */
  const IMGC: Record<string, string> = {};
  /** "Nib & Nosh Cafe" for each photograph on a café wall now, by the page's key. */
  const ONWALL: Record<string, string> = {};
  let blackAndWhite = false;

  for (const artwork of catalogue) {
    const curatedKey = artwork.photoId ? curated.get(artwork.photoId) : undefined;
    const words = fullStory(artwork);
    const pageKey = curatedKey ?? `p-${(artwork.photoId || artwork.id).toLowerCase()}`;
    if (words) STORY[pageKey] = words;
    const walls = onWall.get(artwork.id);
    if (walls?.length) ONWALL[pageKey] = placeLabel(walls);
    if (curatedKey) {
      const large = imageOf(artwork);
      if (large) IMGC[curatedKey] = large;
      continue;
    }
    const key = `p-${(artwork.photoId || artwork.id).toLowerCase()}`;
    const artist = artwork.artist?.name?.trim() || 'ARTINU photographer';
    A[key] = [artwork.title, artist, artwork.location || artwork.artist?.city || '', artwork.photoId || '', caption(artwork)];
    if (artwork.category === 'black_white') blackAndWhite = true;
    const rooms = [...new Set((artwork.suitableFor ?? []).map((space) => ROOMS[space]).filter(Boolean) as string[])];
    F[key] = {
      cat: [artwork.category],
      mood: (artwork.mood ?? []).find((mood) => MOODS.includes(mood)) ?? 'serene',
      color: (artwork.colors ?? []).find((color) => COLORS.includes(color)) ?? 'multi',
      room: rooms.length ? rooms : ['cafe', 'home'],
      tag: (artwork.tags ?? []).map((tag) => tag.toLowerCase()).slice(0, 6),
    };
    IMG[key] = tileOf(artwork);
    IMGL[key] = imageOf(artwork);
    if (artwork.artist?.slug) SLUG[artist] = artwork.artist.slug;
  }

  /*
    Newest upload first: each photograph's place by upload date, the curated
    ones included (by their page key). A curated photograph the catalogue does
    not have keeps its designed place after all of these.
  */
  const NEWEST: Record<string, number> = {};
  [...catalogue]
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .forEach((artwork, index) => {
      const key = (artwork.photoId && curated.get(artwork.photoId)) || `p-${(artwork.photoId || artwork.id).toLowerCase()}`;
      if (!(key in NEWEST)) NEWEST[key] = index;
    });

  const merged = html
    .replace('window.ARTS=A;', `Object.assign(A,${js(A)});const IMG=${js(IMG)},IMGL=${js(IMGL)},STORY=${js(STORY)},IMGC=${js(IMGC)},ONWALL=${js(ONWALL)};window.ARTS=A;`)
    .replace(
      'const ORDER=Object.keys(F);',
      `Object.assign(F,${js(F)});for(const k of ${js(retired)})delete F[k];const NEWEST=${js(NEWEST)},DESIGNED=Object.fromEntries(Object.keys(F).map((k,i)=>[k,i])),newRank=k=>(k in NEWEST)?NEWEST[k]:1e9+DESIGNED[k];const ORDER=Object.keys(F).sort((a,b)=>newRank(a)-newRank(b));`,
    )
    // Sort by: "Newest first" is the opening order; the designed order stays available.
    .replace('<option value="cur">Curator’s order</option>', '<option value="cur">Newest first</option><option value="des">Curator’s order</option>')
    .replace('else l.sort((a,b)=>a.i-b.i);', "else if(S.sort==='des') l.sort((a,b)=>DESIGNED[a.k]-DESIGNED[b.k]); else l.sort((a,b)=>a.i-b.i);")
    .replace('const SLUG={', `const SLUG={...${js(SLUG)},`)
    .replace('const L={cat:{', blackAndWhite ? "const L={cat:{black_white:'Black & white'," : 'const L={cat:{')
    // The photo view shows the whole story, not the one-line caption.
    .replace("$('#lbC').textContent=p.c;", "$('#lbC').textContent=(typeof STORY!=='undefined'&&STORY[k])||p.c;")
    .replace('.lb-c{font:italic 400 17px/1.5 var(--serif);color:#3d3831;margin:18px 0}', '.lb-c{font:italic 400 17px/1.5 var(--serif);color:#3d3831;margin:18px 0;white-space:pre-line}')
    .replace('const im=await loadImg(p.img);', "const im=await loadImg((W>512&&typeof IMGL!=='undefined'&&IMGL[key])||p.img);")
    .replace(/img:`\/rd\/img\/a-\$\{k\}\.webp`/g, 'img:((typeof IMG!=="undefined"&&IMG[k])||`/rd/img/a-${k}.webp`)')
    .replace(/'\/rd\/img\/a-'\+K\[k\+\+%K\.length\]\+'\.webp'/g, "(q=>(typeof IMG!=='undefined'&&IMG[q])||'/rd/img/a-'+q+'.webp')(K[k++%K.length])");
  return { html: merged, live: true };
}
