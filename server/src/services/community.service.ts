/**
 * The photographer community: posts, APPRECIATE, comments, profile visits and a
 * person's own activity.
 *
 * ── Who is appreciating ─────────────────────────────────────────────────────
 *
 * A signed-in appreciation belongs to the account. A signed-out one belongs to
 * the browser: it keeps a random visitor id (VISITOR_HEADER) and the server
 * stores only an HMAC of it, so the id cannot be read back out of the database,
 * and an HMAC of the IP for the per-network caps - never the address itself.
 *
 * ── What stops inflation ────────────────────────────────────────────────────
 *
 * Duplicates are refused by unique indexes (one per account, one per browser,
 * per photograph). Minting fresh visitor ids is bounded by caps on what one
 * network may add in a day, plus a burst limit per identity and per network.
 * The burst limit is in-process and on in every environment, unlike the
 * express-rate-limit limiters, which are skipped in development - an anti-spam
 * rule that only exists in production cannot be tested.
 */
import { createHmac } from 'node:crypto';
import type { Request } from 'express';
import {
  APPRECIATION_MILESTONES,
  VISITOR_HEADER,
  haversineKm,
  type ActivityItem,
  type AppreciationState,
  type Artwork,
  type CommunityArtist,
  type CommunityComment,
  type CommunityPost,
  type FeedQuery,
  type Paginated,
} from '@artinu/shared';
import { env } from '@/config/env';
import { db, type AppreciationRecord, type CommentRecord, type StoredUser } from '@/database/db';
import { paginate } from '@/database/table';
import { recordAudit } from '@/services/audit.service';
import { featuredArtistIds } from '@/services/featured-artists.service';
import { notify } from '@/services/notification.service';
import { broadcast } from '@/services/sse.service';
import { artistSlug } from '@/services/user.service';
import { badRequest, conflict, forbidden, isUniqueViolation, notFound, tooMany } from '@/utils/errors';
import { now } from '@/utils/ids';
import { logger } from '@/utils/logger';

// ── Identity ────────────────────────────────────────────────────────────────

export interface Viewer {
  user: StoredUser | null;
  /** HMAC of the browser's visitor id, when it sent a well-formed one. */
  visitorHash: string | null;
  /** HMAC of the client IP (behind Render's proxy - `trust proxy` is set). */
  ipHash: string | null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An HMAC, so a stored value cannot be turned back into the id or address it came from. */
export function identityHash(kind: 'visitor' | 'ip' | 'user', value: string): string {
  return createHmac('sha256', env.JWT_SECRET).update(`community:${kind}:${value.toLowerCase()}`).digest('hex');
}

export function viewerFrom(req: Request): Viewer {
  const visitor = req.get(VISITOR_HEADER)?.trim();
  const ip = req.ip ?? req.socket.remoteAddress ?? null;
  return {
    user: req.user ?? null,
    visitorHash: visitor && UUID_PATTERN.test(visitor) ? identityHash('visitor', visitor) : null,
    ipHash: ip ? identityHash('ip', ip) : null,
  };
}

// ── Burst limits ────────────────────────────────────────────────────────────

class SlidingWindow {
  private hits = new Map<string, number[]>();

  allow(key: string, limit: number, windowMs: number): boolean {
    const at = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((time) => at - time < windowMs);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(at);
    this.hits.set(key, recent);
    if (this.hits.size > 20_000) {
      for (const [entry, times] of this.hits) {
        if (!times.some((time) => at - time < windowMs)) this.hits.delete(entry);
      }
    }
    return true;
  }
}

const bursts = new SlidingWindow();

export function allowBurst(key: string, limit: number, windowMs = 60_000): boolean {
  return bursts.allow(key, limit, windowMs);
}

export const ENGAGEMENT_LIMITS = {
  appreciationsPerIdentityPerMinute: 30,
  appreciationsPerNetworkPerMinute: 120,
  /** Signed-out appreciations one network may add to one photograph in a day. */
  anonymousPerArtworkPerNetworkPerDay: 10,
  /** Signed-out appreciations one network may add in a day, across photographs. */
  anonymousPerNetworkPerDay: 300,
  commentsPerAccountPerMinute: 5,
} as const;

const DAY_MS = 86_400_000;

// ── Artists and posts ───────────────────────────────────────────────────────

/** The public card for each photographer id given. */
export async function artistDirectory(userIds: string[]): Promise<Map<string, CommunityArtist>> {
  const directory = new Map<string, CommunityArtist>();
  if (userIds.length === 0) return directory;
  const [profiles, users, curated] = await Promise.all([
    db.profiles.find({ where: { userId: userIds } }),
    db.users.find({ where: { id: userIds } }),
    featuredArtistIds(),
  ]);
  const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]));
  const featured = new Set(curated);
  for (const user of users) {
    const profile = profileByUser.get(user.id);
    if (!profile) continue;
    directory.set(user.id, {
      id: user.id,
      slug: artistSlug(profile, user.id),
      name: (profile.displayName ?? '').trim() || (profile.fullName ?? '').trim() || 'ARTINU photographer',
      avatarUrl: profile.avatarUrl ?? null,
      city: profile.city ?? null,
      photographerCode: profile.photographerCode ?? null,
      featured: featured.has(user.id),
    });
  }
  return directory;
}

/** Every appreciation row for these photographs, grouped by photograph. */
export async function indexAppreciations(artworkIds: string[]): Promise<Map<string, AppreciationRecord[]>> {
  const index = new Map<string, AppreciationRecord[]>();
  if (artworkIds.length === 0) return index;
  for (const row of await db.artworkAppreciations.find({ where: { artworkId: artworkIds } })) {
    const bucket = index.get(row.artworkId) ?? [];
    bucket.push(row);
    index.set(row.artworkId, bucket);
  }
  return index;
}

async function countVisibleComments(artworkIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (artworkIds.length === 0) return counts;
  for (const row of await db.artworkComments.find({ where: { artworkId: artworkIds, status: 'visible' } })) {
    counts.set(row.artworkId, (counts.get(row.artworkId) ?? 0) + 1);
  }
  return counts;
}

/** The active ARTINU spaces each photograph hangs in. */
async function displayedAt(artworkIds: string[]): Promise<Map<string, { slug: string; name: string }[]>> {
  const placed = new Map<string, { slug: string; name: string }[]>();
  if (artworkIds.length === 0) return placed;
  const rows = await db.locationInstallations.find({ where: { artworkId: artworkIds, state: 'active' } });
  if (rows.length === 0) return placed;
  const locations = await db.locations.find({
    where: { id: [...new Set(rows.map((row) => row.locationId))], status: 'active' },
  });
  const byId = new Map(locations.map((location) => [location.id, location]));
  for (const row of rows) {
    const location = byId.get(row.locationId);
    if (!location) continue;
    const bucket = placed.get(row.artworkId) ?? [];
    bucket.push({ slug: location.slug, name: location.name });
    placed.set(row.artworkId, bucket);
  }
  return placed;
}

/** Whether these rows include the viewer's appreciation. */
export function viewerAppreciated(rows: AppreciationRecord[] | undefined, viewer: Viewer): boolean {
  return (rows ?? []).some((row) =>
    viewer.user
      ? row.userId === viewer.user.id ||
        (!row.userId && Boolean(viewer.visitorHash) && row.visitorHash === viewer.visitorHash)
      : Boolean(viewer.visitorHash) && row.visitorHash === viewer.visitorHash,
  );
}

const captionOf = (artwork: Artwork) => artwork.story?.trim() || artwork.description?.trim() || null;

/** Approved photographs, as the community shows them to this viewer. */
export async function buildPosts(
  artworks: Artwork[],
  viewer: Viewer,
  distances?: Map<string, number>,
): Promise<CommunityPost[]> {
  if (artworks.length === 0) return [];
  const ids = artworks.map((artwork) => artwork.id);
  const [artists, appreciations, comments, saved, placed] = await Promise.all([
    artistDirectory([...new Set(artworks.map((artwork) => artwork.artistId))]),
    indexAppreciations(ids),
    countVisibleComments(ids),
    viewer.user ? db.wishlists.find({ where: { userId: viewer.user.id, artworkId: ids } }) : Promise.resolve([]),
    displayedAt(ids),
  ]);
  const savedIds = new Set(saved.map((entry) => entry.artworkId));

  return artworks.flatMap((artwork) => {
    const artist = artists.get(artwork.artistId);
    if (!artist) return [];
    const rows = appreciations.get(artwork.id);
    const post: CommunityPost = {
      id: artwork.id,
      title: artwork.title,
      caption: captionOf(artwork),
      imageUrl: artwork.imageUrl,
      thumbnailUrl: artwork.thumbnailUrl,
      imageVariants: artwork.imageVariants ?? null,
      width: artwork.width,
      height: artwork.height,
      orientation: artwork.orientation,
      dominantColor: artwork.dominantColor,
      category: artwork.category,
      location: artwork.location ?? null,
      latitude: artwork.latitude ?? null,
      longitude: artwork.longitude ?? null,
      photoId: artwork.photoId ?? null,
      featured: artwork.featured,
      views: artwork.views,
      appreciations: rows?.length ?? 0,
      comments: comments.get(artwork.id) ?? 0,
      appreciated: viewerAppreciated(rows, viewer),
      saved: savedIds.has(artwork.id),
      createdAt: artwork.createdAt,
      artist,
      distanceKm: distances?.get(artwork.id) ?? null,
      displayedAt: placed.get(artwork.id) ?? [],
    };
    return [post];
  });
}

/** A photograph anyone may see. Anything else is "not found", never "forbidden". */
export async function publicArtwork(artworkId: string): Promise<Artwork> {
  const artwork = await db.artworks.byId(artworkId);
  if (!artwork || artwork.status !== 'approved') throw notFound('That photograph');
  return artwork;
}

// ── Feed ────────────────────────────────────────────────────────────────────

export interface FeedPage extends Paginated<CommunityPost> {
  /** Following needs an account. */
  needsSignIn?: boolean;
  /** Nearby needs a position (or, signed in, a city on the profile). */
  needsLocation?: boolean;
}

const emptyPage = (pageSize: number): Paginated<CommunityPost> => ({ items: [], page: 1, pageSize, total: 0, totalPages: 1 });

/** No photographer twice in a row when someone else could go between. */
function spreadArtists(list: Artwork[]): Artwork[] {
  const head = list.slice(0, 240);
  const result: Artwork[] = [];
  while (head.length > 0) {
    const last = result.at(-1)?.artistId;
    const index = head.findIndex((artwork) => artwork.artistId !== last);
    result.push(head.splice(index === -1 ? 0 : index, 1)[0]!);
  }
  return [...result, ...list.slice(240)];
}

async function rankForYou(artworks: Artwork[], viewer: Viewer): Promise<Artwork[]> {
  const appreciations = await indexAppreciations(artworks.map((artwork) => artwork.id));
  let followed = new Set<string>();
  const affinity = new Map<string, number>();
  if (viewer.user) {
    const userId = viewer.user.id;
    const [follows, mine, saved] = await Promise.all([
      db.follows.find({ where: { userId } }),
      db.artworkAppreciations.find({ where: { userId } }),
      db.wishlists.find({ where: { userId } }),
    ]);
    followed = new Set(follows.map((follow) => follow.artistId));
    const liked = new Set([...mine.map((row) => row.artworkId), ...saved.map((entry) => entry.artworkId)]);
    for (const artwork of artworks) {
      if (liked.has(artwork.id)) affinity.set(artwork.category, (affinity.get(artwork.category) ?? 0) + 1);
    }
  }
  const at = Date.now();
  const score = (artwork: Artwork) => {
    const ageDays = Math.max(0, (at - Date.parse(artwork.createdAt)) / DAY_MS);
    return (
      3 / (1 + ageDays / 14) +
      Math.log1p(appreciations.get(artwork.id)?.length ?? 0) +
      Math.log1p(artwork.views) * 0.15 +
      (artwork.featured ? 0.8 : 0) +
      (followed.has(artwork.artistId) ? 1.5 : 0) +
      Math.min(1.5, (affinity.get(artwork.category) ?? 0) * 0.3)
    );
  };
  const scored = new Map(artworks.map((artwork) => [artwork.id, score(artwork)]));
  const sorted = [...artworks].sort(
    (a, b) => scored.get(b.id)! - scored.get(a.id)! || b.createdAt.localeCompare(a.createdAt),
  );
  return spreadArtists(sorted);
}

export async function feed(query: FeedQuery, viewer: Viewer): Promise<FeedPage> {
  let artworks = await db.artworks.find({ where: { status: 'approved' } });
  if (query.category) artworks = artworks.filter((artwork) => artwork.category === query.category);
  const newest = (a: Artwork, b: Artwork) => b.createdAt.localeCompare(a.createdAt);
  const distances = new Map<string, number>();

  switch (query.tab) {
    case 'latest':
      artworks.sort(newest);
      break;
    case 'featured':
      artworks = artworks.filter((artwork) => artwork.featured).sort(newest);
      break;
    case 'following': {
      if (!viewer.user) return { ...emptyPage(query.pageSize), needsSignIn: true };
      const followed = new Set(
        (await db.follows.find({ where: { userId: viewer.user.id } })).map((follow) => follow.artistId),
      );
      artworks = artworks.filter((artwork) => followed.has(artwork.artistId)).sort(newest);
      break;
    }
    case 'nearby': {
      if (query.lat !== undefined && query.lng !== undefined) {
        const origin = { lat: query.lat, lng: query.lng };
        artworks = artworks.filter((artwork) => {
          if (artwork.latitude == null || artwork.longitude == null) return false;
          const km = haversineKm(origin, { lat: artwork.latitude, lng: artwork.longitude });
          distances.set(artwork.id, Math.round(km * 10) / 10);
          return km <= query.radiusKm;
        });
        artworks.sort((a, b) => distances.get(a.id)! - distances.get(b.id)!);
        break;
      }
      const city = viewer.user ? (await db.profiles.findOne({ userId: viewer.user.id }))?.city?.trim() : null;
      if (!city) return { ...emptyPage(query.pageSize), needsLocation: true };
      const needle = city.toLowerCase();
      const localArtists = new Set(
        (await db.profiles.find())
          .filter((profile) => profile.city?.trim().toLowerCase() === needle)
          .map((profile) => profile.userId),
      );
      artworks = artworks
        .filter((artwork) => localArtists.has(artwork.artistId) || artwork.location?.toLowerCase().includes(needle))
        .sort(newest);
      break;
    }
    default:
      artworks = await rankForYou(artworks, viewer);
  }

  const page = paginate(artworks, query.page, query.pageSize);
  return { ...page, items: await buildPosts(page.items, viewer, distances) };
}

/** One photograph, opened - counted as a view the way the gallery counts one. */
export async function postDetail(artworkId: string, viewer: Viewer): Promise<CommunityPost> {
  const artwork = await publicArtwork(artworkId);
  // A view should never delay or fail the answer.
  void db.artworks.update(artwork.id, { views: artwork.views + 1 }).catch(() => undefined);
  const [post] = await buildPosts([{ ...artwork, views: artwork.views + 1 }], viewer);
  if (!post) throw notFound('That photograph');
  return post;
}

// ── APPRECIATE ──────────────────────────────────────────────────────────────

function publish(artworkId: string, count: number) {
  broadcast('content-updates', 'community-appreciation', { artworkId, count });
}

async function displayName(userId: string): Promise<string> {
  const profile = await db.profiles.findOne({ userId });
  return (profile?.displayName ?? '').trim() || (profile?.fullName ?? '').trim() || 'Someone';
}

async function notifyAppreciation(artwork: Artwork, by: StoredUser | null, count: number) {
  if (by) {
    if (by.id === artwork.artistId) return;
    await notify({
      userId: artwork.artistId,
      type: 'appreciation',
      title: `${await displayName(by.id)} appreciated “${artwork.title}”`,
      body: 'Your photograph was appreciated in the ARTINU community.',
      link: `/community/p/${artwork.id}`,
    });
    return;
  }
  if (!(APPRECIATION_MILESTONES as readonly number[]).includes(count)) return;
  await notify({
    userId: artwork.artistId,
    type: 'appreciation',
    title:
      count === 1
        ? `“${artwork.title}” received its first appreciation`
        : `“${artwork.title}” reached ${count} appreciations`,
    body: 'Visitors to the ARTINU community are appreciating your photograph.',
    link: `/community/p/${artwork.id}`,
  });
}

/** Refuses what one network may add without an account, counted from stored rows. */
async function enforceNetworkCaps(artworkId: string, ipHash: string | null) {
  if (!ipHash) return;
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const recent = await db.artworkAppreciations.find({
    where: { ipHash },
    filter: (row) => !row.userId && row.createdAt >= since,
  });
  if (recent.length >= ENGAGEMENT_LIMITS.anonymousPerNetworkPerDay) {
    throw tooMany('This network has appreciated a great deal today. Sign in to keep appreciating.');
  }
  if (recent.filter((row) => row.artworkId === artworkId).length >= ENGAGEMENT_LIMITS.anonymousPerArtworkPerNetworkPerDay) {
    throw tooMany('This photograph has had many appreciations from your network today. Sign in to add yours.');
  }
}

/** Inserts, treating a lost race against the unique index as "already there". */
async function insertAppreciation(record: Omit<AppreciationRecord, 'id'>): Promise<boolean> {
  try {
    await db.artworkAppreciations.insert(record);
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

function assertBurst(viewer: Viewer) {
  const identity = viewer.user ? `u:${viewer.user.id}` : `v:${viewer.visitorHash}`;
  const tooFast =
    !bursts.allow(`appreciate:${identity}`, ENGAGEMENT_LIMITS.appreciationsPerIdentityPerMinute, 60_000) ||
    (viewer.ipHash !== null &&
      !bursts.allow(`appreciate-net:${viewer.ipHash}`, ENGAGEMENT_LIMITS.appreciationsPerNetworkPerMinute, 60_000));
  if (tooFast) throw tooMany('You are appreciating very quickly - take a breath and try again in a minute.');
}

function requireIdentity(viewer: Viewer) {
  if (!viewer.user && !viewer.visitorHash) {
    throw badRequest('Appreciating without an account needs a visitor id from this browser.');
  }
}

export async function appreciationState(artworkId: string, viewer: Viewer): Promise<AppreciationState> {
  await publicArtwork(artworkId);
  const rows = await db.artworkAppreciations.find({ where: { artworkId } });
  return { artworkId, appreciated: viewerAppreciated(rows, viewer), count: rows.length };
}

export async function appreciate(artworkId: string, viewer: Viewer): Promise<AppreciationState> {
  const artwork = await publicArtwork(artworkId);
  requireIdentity(viewer);
  assertBurst(viewer);

  let created = false;
  if (viewer.user) {
    const mine = await db.artworkAppreciations.findOne({ artworkId, userId: viewer.user.id });
    if (!mine) {
      const fromThisBrowser = viewer.visitorHash
        ? await db.artworkAppreciations.findOne({ artworkId, visitorHash: viewer.visitorHash })
        : null;
      if (fromThisBrowser && !fromThisBrowser.userId) {
        // Appreciated signed out, now signed in: it becomes theirs, counted once.
        await db.artworkAppreciations.update(fromThisBrowser.id, { userId: viewer.user.id });
      } else {
        created = await insertAppreciation({
          artworkId,
          userId: viewer.user.id,
          visitorHash: null,
          ipHash: viewer.ipHash,
          createdAt: now(),
        });
      }
    }
  } else {
    const mine = await db.artworkAppreciations.findOne({ artworkId, visitorHash: viewer.visitorHash });
    if (!mine) {
      await enforceNetworkCaps(artworkId, viewer.ipHash);
      created = await insertAppreciation({
        artworkId,
        userId: null,
        visitorHash: viewer.visitorHash,
        ipHash: viewer.ipHash,
        createdAt: now(),
      });
    }
  }

  const count = await db.artworkAppreciations.count({ artworkId });
  if (created) {
    publish(artworkId, count);
    void notifyAppreciation(artwork, viewer.user, count).catch((error) =>
      logger.warn('Could not notify an appreciation', error),
    );
  }
  return { artworkId, appreciated: true, count };
}

export async function withdrawAppreciation(artworkId: string, viewer: Viewer): Promise<AppreciationState> {
  await publicArtwork(artworkId);
  requireIdentity(viewer);
  assertBurst(viewer);

  const rows = await db.artworkAppreciations.find({ where: { artworkId } });
  const mine = rows.find((row) =>
    viewer.user
      ? row.userId === viewer.user.id || (!row.userId && row.visitorHash === viewer.visitorHash)
      : row.visitorHash === viewer.visitorHash && !row.userId,
  );
  if (mine) await db.artworkAppreciations.remove(mine.id);
  const count = await db.artworkAppreciations.count({ artworkId });
  if (mine) publish(artworkId, count);
  return { artworkId, appreciated: false, count };
}

// ── Comments ────────────────────────────────────────────────────────────────

async function commentAuthors(userIds: string[]) {
  const authors = new Map<string, CommunityComment['author']>();
  if (userIds.length === 0) return authors;
  const [users, profiles] = await Promise.all([
    db.users.find({ where: { id: userIds } }),
    db.profiles.find({ where: { userId: userIds } }),
  ]);
  const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]));
  for (const user of users) {
    const profile = profileByUser.get(user.id);
    authors.set(user.id, {
      id: user.id,
      name: (profile?.displayName ?? '').trim() || (profile?.fullName ?? '').trim() || 'ARTINU member',
      avatarUrl: profile?.avatarUrl ?? null,
      slug: user.role === 'artist' && profile ? artistSlug(profile, user.id) : null,
      role: user.role,
    });
  }
  return authors;
}

function toComment(
  row: CommentRecord,
  authors: Map<string, CommunityComment['author']>,
  viewer: Viewer,
): CommunityComment {
  return {
    id: row.id,
    artworkId: row.artworkId,
    body: row.body,
    status: row.status,
    createdAt: row.createdAt,
    mine: viewer.user?.id === row.userId,
    author: authors.get(row.userId) ?? { id: row.userId, name: 'Former member', avatarUrl: null, slug: null, role: 'guest' },
  };
}

export async function listComments(artworkId: string, viewer: Viewer): Promise<CommunityComment[]> {
  await publicArtwork(artworkId);
  const rows = await db.artworkComments.find({
    where: { artworkId, status: 'visible' },
    orderBy: { field: 'createdAt', direction: 'asc' },
    limit: 300,
  });
  const authors = await commentAuthors([...new Set(rows.map((row) => row.userId))]);
  return rows.map((row) => toComment(row, authors, viewer));
}

export async function addComment(artworkId: string, viewer: Viewer, body: string): Promise<CommunityComment> {
  const user = viewer.user;
  if (!user) throw forbidden('Sign in to comment.');
  const artwork = await publicArtwork(artworkId);
  if (!bursts.allow(`comment:${user.id}`, ENGAGEMENT_LIMITS.commentsPerAccountPerMinute, 60_000)) {
    throw tooMany('You are commenting very quickly - give it a minute.');
  }
  const text = body.trim();
  const tenMinutesAgo = new Date(Date.now() - 10 * 60_000).toISOString();
  const repeat = await db.artworkComments.findOne({ artworkId, userId: user.id, body: text });
  if (repeat && repeat.createdAt >= tenMinutesAgo) throw conflict('You have just posted that comment.');

  const at = now();
  const row = await db.artworkComments.insert({
    artworkId,
    userId: user.id,
    body: text,
    status: 'visible',
    hiddenBy: null,
    hiddenAt: null,
    createdAt: at,
    updatedAt: at,
  });
  const count = await db.artworkComments.count({ artworkId, status: 'visible' });
  broadcast('content-updates', 'community-comment', { artworkId, count });
  if (artwork.artistId !== user.id) {
    void displayName(user.id)
      .then((name) =>
        notify({
          userId: artwork.artistId,
          type: 'comment',
          title: `${name} commented on “${artwork.title}”`,
          body: text.length > 140 ? `${text.slice(0, 137)}…` : text,
          link: `/community/p/${artwork.id}`,
        }),
      )
      .catch((error) => logger.warn('Could not notify a comment', error));
  }
  return toComment(row, await commentAuthors([user.id]), viewer);
}

export async function deleteOwnComment(commentId: string, viewer: Viewer): Promise<void> {
  const comment = await db.artworkComments.byId(commentId);
  if (!comment) throw notFound('That comment');
  if (!viewer.user || comment.userId !== viewer.user.id) {
    throw forbidden('Only the person who wrote a comment can delete it.');
  }
  await db.artworkComments.remove(comment.id);
  const count = await db.artworkComments.count({ artworkId: comment.artworkId, status: 'visible' });
  broadcast('content-updates', 'community-comment', { artworkId: comment.artworkId, count });
}

/** The newest comments everywhere, hidden ones included - for moderators. */
export async function recentComments(limit = 100) {
  const rows = await db.artworkComments.find({ orderBy: { field: 'createdAt', direction: 'desc' }, limit });
  const [authors, artworks] = await Promise.all([
    commentAuthors([...new Set(rows.map((row) => row.userId))]),
    rows.length ? db.artworks.find({ where: { id: [...new Set(rows.map((row) => row.artworkId))] } }) : Promise.resolve([]),
  ]);
  const byId = new Map(artworks.map((artwork) => [artwork.id, artwork]));
  const viewer: Viewer = { user: null, visitorHash: null, ipHash: null };
  return rows.map((row) => ({
    ...toComment(row, authors, viewer),
    artwork: byId.has(row.artworkId)
      ? { id: row.artworkId, title: byId.get(row.artworkId)!.title, thumbnailUrl: byId.get(row.artworkId)!.thumbnailUrl }
      : null,
  }));
}

export async function moderateComment(commentId: string, status: 'visible' | 'hidden', moderator: StoredUser) {
  const comment = await db.artworkComments.byId(commentId);
  if (!comment) throw notFound('That comment');
  const at = now();
  const updated = await db.artworkComments.update(comment.id, {
    status,
    hiddenBy: status === 'hidden' ? moderator.id : null,
    hiddenAt: status === 'hidden' ? at : null,
    updatedAt: at,
  });
  await recordAudit({
    action: status === 'hidden' ? 'community.comment_hidden' : 'community.comment_restored',
    entity: 'artwork_comment',
    entityId: comment.id,
    meta: { artworkId: comment.artworkId },
  } as Parameters<typeof recordAudit>[0]);
  const count = await db.artworkComments.count({ artworkId: comment.artworkId, status: 'visible' });
  broadcast('content-updates', 'community-comment', { artworkId: comment.artworkId, count });
  return updated;
}

// ── Profile visits ──────────────────────────────────────────────────────────

const today = () => new Date().toISOString().slice(0, 10);

/** One visit per visitor per profile per day; your own profile never counts. */
export async function recordProfileVisit(artistId: string, viewer: Viewer): Promise<void> {
  if (viewer.user?.id === artistId) return;
  const visitorHash = viewer.user ? identityHash('user', viewer.user.id) : viewer.visitorHash;
  if (!visitorHash) return;
  const artist = await db.users.byId(artistId);
  if (!artist || artist.role !== 'artist') throw notFound('That photographer');
  if (viewer.ipHash && !bursts.allow(`visit:${viewer.ipHash}`, 120, 60_000)) return;
  try {
    await db.profileVisits.insert({ artistId, visitorHash, visitedOn: today(), createdAt: now() });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
}

// ── Your own activity ───────────────────────────────────────────────────────

export async function myActivity(user: StoredUser): Promise<ActivityItem[]> {
  const recent = { orderBy: { field: 'createdAt' as const, direction: 'desc' as const }, limit: 40 };
  const [appreciations, comments, follows, submissions] = await Promise.all([
    db.artworkAppreciations.find({ where: { userId: user.id }, ...recent }),
    db.artworkComments.find({ where: { userId: user.id }, ...recent }),
    db.follows.find({ where: { userId: user.id }, ...recent }),
    db.themeSubmissions.find({ where: { userId: user.id }, ...recent }),
  ]);
  const artworkIds = [
    ...new Set([...appreciations, ...comments, ...submissions].map((row) => row.artworkId)),
  ];
  const [artworks, artists, themes] = await Promise.all([
    artworkIds.length ? db.artworks.find({ where: { id: artworkIds } }) : Promise.resolve([]),
    artistDirectory([...new Set(follows.map((follow) => follow.artistId))]),
    submissions.length
      ? db.communityThemes.find({ where: { id: [...new Set(submissions.map((row) => row.themeId))] } })
      : Promise.resolve([]),
  ]);
  const artworkById = new Map(artworks.map((artwork) => [artwork.id, artwork]));
  const themeById = new Map(themes.map((theme) => [theme.id, theme]));
  const card = (artworkId: string) => {
    const artwork = artworkById.get(artworkId);
    return artwork ? { id: artwork.id, title: artwork.title, thumbnailUrl: artwork.thumbnailUrl } : null;
  };

  const items: ActivityItem[] = [
    ...appreciations.map((row) => ({
      id: `a-${row.id}`,
      kind: 'appreciation' as const,
      at: row.createdAt,
      text: `You appreciated “${artworkById.get(row.artworkId)?.title ?? 'a photograph'}”`,
      link: `/community/p/${row.artworkId}`,
      artwork: card(row.artworkId),
    })),
    ...comments.map((row) => ({
      id: `c-${row.id}`,
      kind: 'comment' as const,
      at: row.createdAt,
      text: `You commented on “${artworkById.get(row.artworkId)?.title ?? 'a photograph'}”: ${row.body.slice(0, 80)}`,
      link: `/community/p/${row.artworkId}`,
      artwork: card(row.artworkId),
    })),
    ...follows.flatMap((row) => {
      const artist = artists.get(row.artistId);
      if (!artist) return [];
      return [
        {
          id: `f-${row.id}`,
          kind: 'follow' as const,
          at: row.createdAt,
          text: `You followed ${artist.name}`,
          link: `/artists/${artist.slug}`,
          actor: { name: artist.name, avatarUrl: artist.avatarUrl, slug: artist.slug },
        },
      ];
    }),
    ...submissions.map((row) => ({
      id: `t-${row.id}`,
      kind: 'theme_submission' as const,
      at: row.createdAt,
      text: `You entered “${artworkById.get(row.artworkId)?.title ?? 'a photograph'}” in ${themeById.get(row.themeId)?.title ?? 'a theme'}`,
      link: themeById.get(row.themeId) ? `/community/themes/${themeById.get(row.themeId)!.slug}` : null,
      artwork: card(row.artworkId),
    })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80);
}
