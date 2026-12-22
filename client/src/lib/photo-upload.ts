import axios from 'axios';
import { api } from '@/lib/api';
import { isHeicFile } from '@/lib/utils';

/** Largest photograph accepted, matching the API and the storage buckets. */
export const MAX_PHOTO_BYTES = 50 * 1024 * 1024;
export const MAX_PHOTO_LABEL = '50 MB';

export interface SentPhoto {
  url: string;
  width: number | null;
  height: number | null;
  bytes: number;
}

/**
 * Send ONE photograph to the API as raw bytes and get back where it is stored.
 *
 * Photographs used to travel as base64 inside the form's JSON. That adds a
 * third to every file and put a whole application in one request, which went
 * over the API's size limit with six phone photographs ("That request was too
 * large."). Bytes, one file per request, do neither.
 *
 * A 50 MB file on a phone connection can take minutes, so this has its own
 * time limit instead of the API's usual 60 seconds, and a dropped connection
 * is tried once more before giving up.
 */
export async function sendPhoto(
  path: string,
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<SentPhoto> {
  const type = isHeicFile(file) && !/^image\/hei[cf]$/i.test(file.type) ? 'image/heic' : file.type || 'image/jpeg';
  const attempt = async () => {
    const { data } = await api.post<SentPhoto>(path, file, {
      headers: { 'Content-Type': type },
      timeout: 20 * 60_000,
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.min(1, event.loaded / event.total));
      },
    });
    return data;
  };
  try {
    return await attempt();
  } catch (error) {
    const dropped = axios.isAxiosError(error) && (!error.response || error.response.status >= 502);
    if (!dropped) throw error;
    onProgress?.(0);
    return attempt();
  }
}

/**
 * A sender that keeps at most `concurrency` photographs going up at once - for
 * starting uploads in the background as soon as photographs are picked.
 */
export function sendQueue(path: string, concurrency = 2) {
  let active = 0;
  const waiting: Array<() => void> = [];
  return async (file: File): Promise<SentPhoto> => {
    while (active >= concurrency) await new Promise<void>((wake) => waiting.push(wake));
    active += 1;
    try {
      return await sendPhoto(path, file);
    } finally {
      active -= 1;
      waiting.shift()?.();
    }
  };
}

/** Runs `task` over `items`, `limit` at a time, keeping order. Stops at the first failure. */
export async function eachWithLimit<T, R>(
  items: T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const index = next;
      next += 1;
      try {
        results[index] = await task(items[index]!, index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
