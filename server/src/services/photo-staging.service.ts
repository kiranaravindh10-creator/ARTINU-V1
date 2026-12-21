import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import { scanJpeg, suggestionFromScan } from '@/services/exif.service';
import {
  MAX_UPLOAD_BYTES,
  removeStored,
  removeVariants,
  storeImageSetFromBuffer,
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
 * stored, checked and given its screen copies right away - the same work the
 * form used to do on submit, spread over the uploads. The form then sends only
 * the addresses. What is remembered here is what that later step needs without
 * reading the file back: its size, its screen copies and its camera date.
 *
 * Only one photograph is processed at a time (see `queue`), so several people
 * uploading at once wait their turn instead of running the server out of memory.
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
  variants: Record<number, string>;
  cameraDate: string | null;
  bytes: number;
  stagedAt: number;
}

const staged = new Map<string, StagedPhoto>();
const KEEP_FOR_MS = 24 * 60 * 60 * 1000;
const MAX_HELD = 3000;

let queue: Promise<unknown> = Promise.resolve();
/** Run heavy image work one job at a time. */
function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

export async function stagePhoto(input: {
  buffer: Buffer;
  contentType: string;
  folder: StorageFolder;
  owner: string;
  fileName?: string;
  photographerId?: string;
}): Promise<{ url: string; width: number | null; height: number | null; bytes: number }> {
  const set = await oneAtATime(() =>
    storeImageSetFromBuffer(input.buffer, input.contentType, input.folder, input.fileName, input.photographerId),
  );
  const { buffer, ...original } = set.original;
  const camera = buffer ? suggestionFromScan(scanJpeg(buffer)) : null;

  staged.set(original.url, {
    owner: input.owner,
    original,
    variants: set.variants,
    cameraDate: camera?.status === 'found' ? camera.date : null,
    bytes: input.buffer.byteLength,
    stagedAt: Date.now(),
  });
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

async function discard(entry: StagedPhoto): Promise<void> {
  await removeStored(entry.original.path).catch(() => undefined);
  await removeVariants(entry.variants).catch(() => undefined);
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
