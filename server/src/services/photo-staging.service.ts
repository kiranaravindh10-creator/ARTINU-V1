import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import { scanJpeg, suggestionFromScan } from '@/services/exif.service';
import {
  MAX_UPLOAD_BYTES,
  removeStored,
  removeVariants,
  screenCopiesFor,
  storeImageBuffer,
  type StorageFolder,
  type StoredFile,
} from '@/services/storage.service';
import { HttpError } from '@/utils/errors';
import { logger } from '@/utils/logger';

/**
 * Photographs uploaded ONE AT A TIME, as raw bytes, ahead of the form that
 * uses them.
 *
 * WHY THIS EXISTS. The application form used to post all 6-15 photographs as
 * base64 inside one JSON body. Base64 adds a third, and the API caps a JSON body
 * at 50 MB, so six ordinary phone photographs of 7 MB each were already over
 * and the form answered "That request was too large." Raising the cap would not
 * have fixed it: fifteen photographs at the new 50 MB each is 1 GB in one
 * request, on a server with 512 MB of memory.
 *
 * So each photograph now goes up on its own, as bytes (no base64), and is
 * stored and checked right away. The form then sends only the addresses. What
 * is remembered here is what that later step needs without reading the file
 * back: its size, its screen copies and its camera date.
 *
 * FAST REPLY. The upload is answered as soon as the original is stored. Its
 * screen copies (400/800/1600 px) - the slow part on the API's small CPU - are
 * made straight after, in the background, while the browser is already sending
 * the next photograph. Whatever needs them (the form's submit, a Studio
 * publish) waits on `variantsReady`, which is usually done by then.
 *
 * One original is stored at a time and one set of copies made at a time (see
 * `serial`), and at most two
 * wait for their copies (see `MAX_WAITING`), so several people uploading at
 * once wait their turn instead of running the server out of memory.
 *
 * Kept in memory on purpose. If the API restarts between an upload and the
 * submit, the application still works - setup reads the file back from storage,
 * as the Console's "retry setup" always has - and a Studio upload asks for the
 * photograph again. Anything never claimed is deleted after a day.
 */

export interface StagedPhoto {
  /** 'application' for the public form, otherwise the uploading user's id. */
  owner: string;
  original: Omit<StoredFile, 'buffer'>;
  /** Filled in when `variantsReady` settles. */
  variants: Record<number, string>;
  /** Resolves once the screen copies are stored (empty if they could not be made). */
  variantsReady: Promise<Record<number, string>>;
  cameraDate: string | null;
  bytes: number;
  stagedAt: number;
}

const staged = new Map<string, StagedPhoto>();
const KEEP_FOR_MS = 24 * 60 * 60 * 1000;
const MAX_HELD = 3000;

/** A queue that runs its jobs one at a time. */
function serial() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
}
/*
  Two queues, so they overlap: storing an original (mostly sending it to
  storage) does not wait behind the previous photograph's screen copies (CPU
  work), and vice versa.
*/
const storeOneAtATime = serial();
const copyOneAtATime = serial();

/** Photographs whose copies are still being made - each holds its file in memory. */
let waiting = 0;
const MAX_WAITING = 2;
const settled: Array<() => void> = [];
function copyDone(): void {
  waiting -= 1;
  settled.splice(0).forEach((wake) => wake());
}
/** Back-pressure: with copies for two photographs still pending, the next upload waits its turn. */
async function roomToWait(): Promise<void> {
  while (waiting >= MAX_WAITING) await new Promise<void>((wake) => settled.push(wake));
}

export async function stagePhoto(input: {
  buffer: Buffer;
  contentType: string;
  folder: StorageFolder;
  owner: string;
  fileName?: string;
  photographerId?: string;
}): Promise<{ url: string; width: number | null; height: number | null; bytes: number }> {
  await roomToWait();
  const stored = await storeOneAtATime(() =>
    storeImageBuffer(input.buffer, input.contentType, input.folder, input.fileName, input.photographerId),
  );
  const { buffer, ...original } = stored;
  const camera = buffer ? suggestionFromScan(scanJpeg(buffer)) : null;

  // The copies are made next, in the background; the reply does not wait for them.
  waiting += 1;
  const variantsReady = copyOneAtATime(() => screenCopiesFor(stored))
    .catch((error) => {
      logger.warn('Could not make screen copies for an upload', error);
      return {} as Record<number, string>;
    })
    .then((variants) => {
      entry.variants = variants;
      stored.buffer = undefined; // let the file's bytes go
      return variants;
    })
    .finally(copyDone);

  const entry: StagedPhoto = {
    owner: input.owner,
    original,
    variants: {},
    variantsReady,
    cameraDate: camera?.status === 'found' ? camera.date : null,
    bytes: input.buffer.byteLength,
    stagedAt: Date.now(),
  };
  staged.set(original.url, entry);
  trim();

  return {
    url: original.url,
    width: original.width ?? null,
    height: original.height ?? null,
    bytes: input.buffer.byteLength,
  };
}

/** A staged photograph, left in place - for a step that may still fail and be retried. */
export function peekStaged(url: string, owner: string): StagedPhoto | null {
  const entry = staged.get(url);
  return entry && entry.owner === owner ? entry : null;
}

/** Done with it: the photograph is now in use (or was deleted by the caller). */
export function releaseStaged(url: string): void {
  staged.delete(url);
}

/** Take a staged photograph for use. Null if it is not staged, or not this owner's. */
export function claimStaged(url: string, owner: string): StagedPhoto | null {
  const entry = staged.get(url);
  if (!entry || entry.owner !== owner) return null;
  staged.delete(url);
  return entry;
}

/** A staged photograph's copies, waited for - but never for more than `limitMs`. */
export async function copiesOf(entry: StagedPhoto, limitMs = 90_000): Promise<Record<number, string>> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<Record<number, string>>((resolve) => {
    timer = setTimeout(() => resolve(entry.variants), limitMs);
  });
  try {
    return await Promise.race([entry.variantsReady, late]);
  } finally {
    clearTimeout(timer);
  }
}

async function discard(entry: StagedPhoto): Promise<void> {
  await removeStored(entry.original.path).catch(() => undefined);
  await removeVariants(await entry.variantsReady.catch(() => entry.variants)).catch(() => undefined);
}

function trim(): void {
  if (staged.size <= MAX_HELD) return;
  const oldest = [...staged.entries()].sort((a, b) => a[1].stagedAt - b[1].stagedAt);
  for (const [url, entry] of oldest.slice(0, staged.size - MAX_HELD)) {
    staged.delete(url);
    void discard(entry);
  }
}

/** Uploaded but never used (the form was abandoned): removed after a day. */
const sweep = setInterval(() => {
  const cutoff = Date.now() - KEEP_FOR_MS;
  for (const [url, entry] of staged) {
    if (entry.stagedAt >= cutoff) continue;
    staged.delete(url);
    void discard(entry).then(() => logger.info(`Removed an upload nobody used: ${entry.original.path}`));
  }
}, 30 * 60 * 1000);
sweep.unref?.();

/**
 * Reads one photograph sent as raw bytes (Content-Type: image/…), up to 50 MB.
 * Anything larger gets a plain sentence instead of "That request was too large."
 */
const rawParser = express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES });
export function rawPhotoBody(req: Request, res: Response, next: NextFunction): void {
  rawParser(req, res, (error?: unknown) => {
    if (error) {
      const status = (error as { status?: number }).status;
      if (status === 413) {
        next(new HttpError(413, `That photograph is larger than ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`, 'payload_too_large'));
        return;
      }
      next(error);
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      next(new HttpError(400, 'No photograph arrived. Please try again.', 'empty_upload'));
      return;
    }
    next();
  });
}
