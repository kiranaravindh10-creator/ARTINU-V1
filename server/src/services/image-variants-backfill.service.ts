import { env } from '@/config/env';
import { db } from '@/database/db';
import { generateVariants } from '@/services/image-variants.service';
import { isRemoteUrl, removeStored, storeDerivative } from '@/services/storage.service';
import { now } from '@/utils/ids';
import { logger } from '@/utils/logger';
import type { Artwork } from '@artinu/shared';

/**
 * SCREEN COPIES FOR PHOTOGRAPHS THAT HAVE NONE, MADE BY THE API ITSELF.
 *
 * ── Why this exists next to scripts/backfill-image-variants.ts ─────────────
 *
 * Photographs uploaded before resized copies existed still have none: their
 * `thumbnailUrl` IS the original, typically a 1-3 MB camera JPEG. In December
 * 2026 that was 96 of the 184 published photographs - about 240 MB that the
 * gallery, profiles and community pages downloaded to draw tiles a few hundred
 * pixels wide. It is most of why the site felt slow.
 *
 * The backfill script fixes exactly this, but it needs the live storage
 * credentials on the machine that runs it, and the only machine that has them
 * is the API host. So the API runs the same steps itself, once, a couple of
 * minutes after it starts. When nothing is missing it costs one read.
 *
 * ── How it stays harmless ──────────────────────────────────────────────────
 *
 *   - Only against the real database and real storage. The in-process demo
 *     store and local disk are left alone.
 *   - The ORIGINAL IS NEVER TOUCHED: it is recorded as `originalUrl` (unless
 *     one is already recorded) for the print shop, exactly as the script does.
 *   - One photograph at a time, with a pause between, so ordinary requests
 *     keep their share of a small instance's CPU and memory.
 *   - The row is re-read just before it is updated. If the photographer has
 *     replaced the image in the meantime, the new copies are removed and the
 *     row is left as it is.
 *   - Any failure is logged and skipped. A later start picks up what is still
 *     missing, so a restart in the middle loses nothing.
 */

/** Hosts whose images ARTINU does not own and which already resize on request. */
const FOREIGN = ['unsplash.com', 'picsum.photos'];

/** After a deploy, long enough for the instance being replaced to have stopped. */
const BOOT_DELAY_MS = 2 * 60_000;

/** Between photographs, so requests are not queued behind the resizing. */
const PAUSE_MS = 3_000;

const DOWNLOAD_TIMEOUT_MS = 60_000;

let running = false;
let bootTimer: NodeJS.Timeout | null = null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const hasVariants = (artwork: Artwork) =>
  Boolean(artwork.imageVariants && Object.keys(artwork.imageVariants).length > 0);

async function download(url: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!response.ok) {
      logger.warn(`image copies: ${response.status} fetching ${url}`);
      return null;
    }
    const contentType = (response.headers.get('content-type') ?? 'image/jpeg').split(';')[0]!.trim();
    return { buffer: Buffer.from(await response.arrayBuffer()), contentType };
  } catch (error) {
    logger.warn(`image copies: could not fetch ${url} - ${(error as Error).message}`);
    return null;
  }
}

/** Uploads every copy under `stem`, or none: a partial set is removed again. */
async function storeAll(
  stem: string,
  variants: Awaited<ReturnType<typeof generateVariants>>,
): Promise<{ urls: Record<number, string>; paths: string[] } | null> {
  const urls: Record<number, string> = {};
  const paths: string[] = [];
  try {
    for (const variant of variants) {
      const result = await storeDerivative('thumbnails', `${stem}-${variant.width}.webp`, variant.buffer, 'image/webp');
      urls[variant.width] = result.url;
      paths.push(result.path);
    }
    return { urls, paths };
  } catch (error) {
    await Promise.all(paths.map((path) => removeStored(path).catch(() => undefined)));
    logger.warn(`image copies: upload failed for ${stem} - ${(error as Error).message}`);
    return null;
  }
}

/** Makes the copies for one photograph. Returns what happened to it. */
async function backfillOne(artwork: Artwork): Promise<'done' | 'skipped' | 'failed'> {
  const source = artwork.originalUrl || artwork.imageUrl;
  if (!source || !isRemoteUrl(source) || FOREIGN.some((host) => source.includes(host))) return 'skipped';

  const downloaded = await download(source);
  if (!downloaded) return 'failed';

  const variants = await generateVariants(downloaded.buffer, downloaded.contentType);
  if (variants.length === 0) return 'skipped';

  const stem = source.split('/').pop()?.replace(/\.[^.]+$/, '') || artwork.id;
  // Uploads never overwrite. A name left behind by an interrupted earlier run
  // would refuse every retry, so a second attempt uses a fresh name.
  const stored = (await storeAll(stem, variants)) ?? (await storeAll(`${stem}-${Date.now().toString(36)}`, variants));
  if (!stored) return 'failed';

  const current = await db.artworks.byId(artwork.id);
  if (!current || hasVariants(current) || current.imageUrl !== artwork.imageUrl) {
    await Promise.all(stored.paths.map((path) => removeStored(path).catch(() => undefined)));
    return 'skipped';
  }

  const widths = Object.keys(stored.urls).map(Number).sort((a, b) => a - b);
  await db.artworks.update(artwork.id, {
    originalUrl: current.originalUrl ?? source,
    imageUrl: stored.urls[widths[widths.length - 1]!],
    thumbnailUrl: stored.urls[widths[0]!],
    imageVariants: stored.urls as unknown as Artwork['imageVariants'],
    updatedAt: now(),
  });
  return 'done';
}

/** Every photograph without screen copies gets them, published ones first. */
export async function backfillMissingVariants(): Promise<{ done: number; skipped: number; failed: number }> {
  const tally = { done: 0, skipped: 0, failed: 0 };
  if (running) return tally;
  running = true;
  try {
    const all = await db.artworks.find({});
    const pending = all
      .filter((artwork) => !hasVariants(artwork))
      .sort((a, b) => Number(b.status === 'approved') - Number(a.status === 'approved'));
    if (pending.length === 0) return tally;

    logger.info(`image copies: ${pending.length} photograph(s) have no screen copies - making them, one at a time`);
    for (const artwork of pending) {
      let outcome: keyof typeof tally;
      try {
        outcome = await backfillOne(artwork);
      } catch (error) {
        outcome = 'failed';
        logger.warn(`image copies: ${artwork.photoId ?? artwork.id} failed - ${(error as Error).message}`);
      }
      tally[outcome] += 1;
      // The pause is for the CPU; a photograph skipped without work needs none.
      if (outcome !== 'skipped') await sleep(PAUSE_MS);
    }
    logger.info(`image copies: made ${tally.done}, skipped ${tally.skipped}, failed ${tally.failed}`);
    return tally;
  } finally {
    running = false;
  }
}

/** Called once the API is listening. Only the live database and storage qualify. */
export function startVariantBackfill(): void {
  if (env.READ_ONLY_MODE || env.DATA_DRIVER !== 'supabase' || env.STORAGE_DRIVER !== 'supabase') return;
  if (bootTimer) return;
  bootTimer = setTimeout(() => {
    bootTimer = null;
    backfillMissingVariants().catch((error) => logger.warn('image copies: stopped -', error));
  }, BOOT_DELAY_MS);
  bootTimer.unref?.();
}
