import {
  artworkEditSchema,
  artworkUploadSchema,
  galleryQuerySchema,
  startingPrice,
  type Artwork,
  type GalleryQuery,
} from '@artinu/shared';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '@/database/db';
import { paginate } from '@/database/table';
import {
  asyncHandler,
  cachePublic,
  photoUploadLimiter,
  requireAuth,
  requireRole,
  uploadLimiter,
  validate,
} from '@/middleware/index';
import { badRequest, conflict, forbidden, notFound } from '@/utils/errors';
import { now } from '@/utils/ids';
import { logger } from '@/utils/logger';
import { recordAudit } from '@/services/audit.service';
import {
  deleteArtwork,
  listRecentlyDeleted,
  recoverArtwork,
} from '@/services/artwork-recovery.service';
import { notify, notifyRole } from '@/services/notification.service';
import { sendModerationDecision, sendUploadReceived } from '@/services/email.service';
import { profileFor } from '@/services/auth.service';
import {
  decodeDataUrl,
  isRemoteUrl,
  removeStored,
  removeVariants,
  storeImageSet,
  type StoredImageSet,
} from '@/services/storage.service';
import { copiesOf, peekStaged, rawPhotoBody, releaseStaged, stagePhoto } from '@/services/photo-staging.service';
import { withArtists } from '@/services/user.service';
import { allocatePhotoId } from '@/services/photo-id.service';
import { suggestCaptureDate } from '@/services/exif.service';
import { searchPlaces } from '@/services/geocode.service';
import { moderateImage } from '@/services/image-moderation.service';
import {
  advisories,
  blockingFailure,
  orientationOf,
  runValidationPipeline,
} from '@/services/validation-pipeline.service';

export const artworkRouter = Router();

const isInternal = (role: string) =>
  ['ceo', 'manager', 'accounts', 'operations', 'it_team'].includes(role);

/** True for Postgres unique-violation errors (code 23505 / "duplicate key"). */
const isDuplicateKey = (error: unknown): boolean =>
  error instanceof Error && /duplicate key|23505/i.test(error.message);

/** Popularity blends the three signals we actually record. */
const popularity = (artwork: Artwork) => artwork.likes + artwork.selections * 20 + artwork.views / 10;

function matchesFacets(artwork: Artwork, query: GalleryQuery): boolean {
  // AND across facet groups, OR within a group.
  if (query.category.length && !query.category.includes(artwork.category)) return false;
  if (query.orientation.length && !query.orientation.includes(artwork.orientation)) return false;
  if (query.mood.length && !artwork.mood.some((mood) => query.mood.includes(mood))) return false;
  if (query.colors.length && !artwork.colors.some((color) => query.colors.includes(color))) return false;
  if (
    query.suitableFor.length &&
    !artwork.suitableFor.some((space) => query.suitableFor.includes(space))
  ) {
    return false;
  }
  if (query.minPrice !== undefined && artwork.priceFrom < query.minPrice) return false;
  if (query.maxPrice !== undefined && artwork.priceFrom > query.maxPrice) return false;
  return true;
}

// ── Gallery ──────────────────────────────────────────────────────────────────

artworkRouter.get(
  '/',
  /*
    The homepage asks this twice on every load (the popular strip, then the
    featured collection by id) and the gallery asks it once per scroll page.
    Thirty seconds of shared caching removes the repeat within a visit and
    across visitors, while a newly approved photograph still appears within
    half a minute.

    Signed-in callers are excluded automatically: the response embeds each
    viewer's own wishlist state via `withArtists(…, req.user?.id)`, and
    `cachePublic` marks anything carrying credentials `private, no-store`.
  */
  cachePublic(30),
  validate(galleryQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const query = req.valid as GalleryQuery;

    let artworks = await db.artworks.find({ where: { status: 'approved' } });
    artworks = artworks.filter((artwork) => matchesFacets(artwork, query));

    if (query.ids?.length) {
      artworks = artworks.filter((artwork) => query.ids!.includes(artwork.id));
    }

    if (query.artistId) {
      artworks = artworks.filter((artwork) => artwork.artistId === query.artistId);
    }

    if (query.q) {
      const needle = query.q.toLowerCase();
      const profiles = await db.profiles.find();
      const nameByUser = new Map(
        profiles.map((profile) => [profile.userId, (profile.displayName || profile.fullName).toLowerCase()]),
      );
      artworks = artworks.filter((artwork) =>
        [
          artwork.title,
          artwork.description ?? '',
          artwork.location ?? '',
          artwork.photoId ?? '',
          artwork.tags.join(' '),
          nameByUser.get(artwork.artistId) ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle),
      );
    }

    switch (query.sort) {
      case 'popular':
        artworks.sort((a, b) => popularity(b) - popularity(a));
        break;
      case 'price_asc':
        artworks.sort((a, b) => a.priceFrom - b.priceFrom);
        break;
      case 'price_desc':
        artworks.sort((a, b) => b.priceFrom - a.priceFrom);
        break;
      default:
        artworks.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    const page = paginate(artworks, query.page, query.pageSize);
    res.json({ ...page, items: await withArtists(page.items, req.user?.id) });
  }),
);

artworkRouter.get(
  '/facets',
  // Counts over the whole approved collection, identical for everyone and
  // recomputed from every row on each call. The gallery requests it alongside
  // the first page of results.
  cachePublic(60),
  asyncHandler(async (_req, res) => {
    const artworks = await db.artworks.find({ where: { status: 'approved' } });

    const tally = (values: string[], counts: Record<string, number>) => {
      for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
    };

    const category: Record<string, number> = {};
    const mood: Record<string, number> = {};
    const colors: Record<string, number> = {};
    const orientation: Record<string, number> = {};
    const suitableFor: Record<string, number> = {};

    for (const artwork of artworks) {
      tally([artwork.category], category);
      tally([artwork.orientation], orientation);
      tally(artwork.mood, mood);
      tally(artwork.colors, colors);
      tally(artwork.suitableFor, suitableFor);
    }

    res.json({ category, mood, colors, orientation, suitableFor });
  }),
);

// ── The artist's own work (before /:id so "mine" is not read as an id) ────────

artworkRouter.get(
  '/mine',
  requireAuth,
  requireRole('artist'),
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const page = Number(req.query.page ?? 1);
    const pageSize = Math.min(60, Number(req.query.pageSize ?? 24));

    const artworks = await db.artworks.find({
      where: { artistId: req.user!.id },
      // Deleted work is listed by /recently-deleted, with its countdown, and nowhere else.
      filter: (artwork) =>
        artwork.status !== 'deleted' && (!status || status === 'all' || artwork.status === status),
      orderBy: { field: 'createdAt', direction: 'desc' },
    });

    res.json(paginate(artworks, page, pageSize));
  }),
);

/*
  The photographer's own deleted photographs, still inside the 17 days.

  Only ever the signed-in artist's: the id comes from the session, and there is
  no parameter that could name anybody else. Registered before '/:id' so the
  path is not read as a photograph id.
*/
artworkRouter.get(
  '/recently-deleted',
  requireAuth,
  requireRole('artist'),
  asyncHandler(async (req, res) => {
    res.json({ items: await listRecentlyDeleted(req.user!.id) });
  }),
);

artworkRouter.get(
  '/wishlist',
  requireAuth,
  asyncHandler(async (req, res) => {
    const entries = await db.wishlists.find({
      where: { userId: req.user!.id },
      orderBy: { field: 'createdAt', direction: 'desc' },
    });

    const artworks = (
      await Promise.all(entries.map((entry) => db.artworks.byId(entry.artworkId)))
    ).filter((artwork): artwork is Artwork => Boolean(artwork) && artwork!.status !== 'deleted');

    res.json(await withArtists(artworks, req.user!.id));
  }),
);

artworkRouter.post(
  '/:id/wishlist',
  requireAuth,
  asyncHandler(async (req, res) => {
    const artwork = await db.artworks.byId(req.params.id);
    if (!artwork || artwork.status === 'deleted') throw notFound('That photograph');

    const existing = await db.wishlists.findOne({ userId: req.user!.id, artworkId: artwork.id });
    if (existing) {
      await db.wishlists.remove(existing.id);
      await db.artworks.update(artwork.id, { likes: Math.max(0, artwork.likes - 1) });
    } else {
      await db.wishlists.insert({ userId: req.user!.id, artworkId: artwork.id, createdAt: now() });
      await db.artworks.update(artwork.id, { likes: artwork.likes + 1 });
    }

    res.json({ wishlisted: !existing });
  }),
);

// ── Upload ───────────────────────────────────────────────────────────────────

/** Photographs a photographer may publish in a rolling week. */
const WEEKLY_UPLOADS = 14;

async function uploadsThisWeek(artistId: string): Promise<number> {
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const mine = await db.artworks.find({ where: { artistId } });
  return mine.filter((artwork) => artwork.createdAt >= oneWeekAgo).length;
}

/*
  The photograph's file, as raw bytes, up to 50 MB - sent before the details
  (POST /artworks below, with its address in place of the base64). A 50 MB file
  cannot travel as base64 in JSON. See photo-staging.service.ts.
*/
artworkRouter.post(
  '/photo',
  requireAuth,
  requireRole('artist'),
  photoUploadLimiter,
  rawPhotoBody,
  asyncHandler(async (req, res) => {
    if ((await uploadsThisWeek(req.user!.id)) >= WEEKLY_UPLOADS) {
      res.status(429).json({ message: `Upload limit reached: ${WEEKLY_UPLOADS} photographs per rolling week.` });
      return;
    }
    const photo = await stagePhoto({
      buffer: req.body as Buffer,
      contentType: req.headers['content-type'] ?? '',
      folder: 'photographers',
      owner: req.user!.id,
      photographerId: req.user!.id,
    });
    res.status(201).json(photo);
  }),
);

const uploadSchema = artworkUploadSchema.extend({
  width: z.coerce.number().int().min(1).optional(),
  height: z.coerce.number().int().min(1).optional(),
});

artworkRouter.post(
  '/',
  requireAuth,
  requireRole('artist'),
  uploadLimiter,
  validate(uploadSchema),
  asyncHandler(async (req, res) => {
    const input = req.valid as z.infer<typeof uploadSchema>;

    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const recentUploads = await db.artworks.find({
      where: { artistId: req.user!.id },
    });
    
    // Filter separately if db.find filter doesn't support complex conditions directly
    const recentCount = recentUploads.filter(a => a.createdAt >= oneWeekAgo).length;
    if (recentCount >= 14) {
      res.status(429).json({ message: 'Upload limit reached: 14 photographs per rolling week.' });
      return;
    }

    /*
     * No image inspection, by product decision.
     *
     * The AI safety check that used to run here has been removed: any
     * photograph, at any size and any resolution, is accepted and published.
     * The only thing still enforced in `storeBase64` is that the payload is
     * genuinely a decodable image of the type it claims and is not empty —
     * without that an upload produces a row pointing at a file no browser can
     * render, which is a broken gallery card rather than a moderation policy.
     *
     * To bring inspection back, restore the `moderateImage` call here; the
     * service in services/image-moderation.service.ts is still intact.
     */
    /*
      Either the photograph's address, from POST /artworks/photo (any size up
      to 50 MB), or the photograph itself as base64 - the original way, kept
      for pages already open in someone's browser.
    */
    const stagedUrl = isRemoteUrl(input.imageBase64) ? input.imageBase64.trim() : null;
    let imageSet: StoredImageSet;
    let fileBytes: number | undefined;
    if (stagedUrl) {
      const staged = peekStaged(stagedUrl, req.user!.id);
      if (!staged) {
        throw badRequest('That photograph needs to be added again - its upload did not finish or has expired.');
      }
      imageSet = { original: staged.original, variants: await copiesOf(staged) };
      fileBytes = staged.bytes;
    } else {
      imageSet = await storeImageSet(input.imageBase64, 'photographers', input.fileName, req.user!.id);
    }
    const stored = imageSet.original;

    // Prefer what the file actually says over what the client claimed, so the
    // stored dimensions and the derived orientation describe the real image.
    const width = stored.width ?? input.width ?? 2400;
    const height = stored.height ?? input.height ?? 1600;
    const orientation = orientationOf(width, height);

    // Automated checks replace the manual review queue: there is no
    // pending/approved/rejected workflow any more, so this is the only thing
    // standing between an upload and the public gallery. It previously ran with
    // `validation: []` hardcoded — every check bypassed and nothing recorded.
    const validation = await runValidationPipeline({
      imageBase64: stagedUrl ? undefined : input.imageBase64,
      bytes: fileBytes,
      imageUrl: stored.url,
      width,
      height,
      title: input.title,
      description: input.description,
      tags: input.tags,
      category: input.category,
      location: input.location,
      artistId: req.user!.id,
    });

    const failure = blockingFailure(validation);
    if (failure) {
      // Reject before the artwork row exists, and take the uploaded file back
      // out of storage so a blocked upload does not leave an orphan behind.
      /*
        `stored.path`, not `stored.url`.

        removeStored bails out early on anything isRemoteUrl() calls remote, and
        with STORAGE_DRIVER=supabase `stored.url` IS a remote https url - so
        this cleanup silently did nothing in production and every rejected
        upload has been left sitting in the bucket. `path` is the
        `<folder>/<name>` form it actually wants.
      */
      await Promise.all([
        removeStored(stored.path).catch((error) =>
          logger.warn(`Could not remove the rejected upload ${stored.path}`, error),
        ),
        removeVariants(imageSet.variants).catch((error) =>
          logger.warn('Could not remove the rejected upload variants', error),
        ),
      ]);
      if (stagedUrl) releaseStaged(stagedUrl);
      throw badRequest(failure.detail);
    }

    const notes = advisories(validation);
    // Everything that clears the checks publishes immediately.
    const status = 'approved';

    // Photo ID is generated server-side and atomically — the client never
    // supplies it. Retry on a duplicate (possible only on the optimistic
    // allocation fallback, when the atomic DB function is not deployed).
    const widths = Object.keys(imageSet.variants)
      .map(Number)
      .sort((a, b) => a - b);
    const smallestVariant = widths.length > 0 ? imageSet.variants[widths[0]] : null;
    const largestVariant = widths.length > 0 ? imageSet.variants[widths[widths.length - 1]] : null;

    const insertArtwork = async (): Promise<Artwork> => {
      let current = await allocatePhotoId(req.user!.id);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          return await db.artworks.insert({
            artistId: req.user!.id,
            title: input.title,
            description: input.description ?? null,
            story: input.story ?? null,
            category: input.category,
            mood: input.mood,
            colors: input.colors,
            suitableFor: [],
            tags: input.tags,
            /*
              THREE DIFFERENT URLS, AND THE DIFFERENCE MATTERS.

                originalUrl    the photographer's file, untouched. This is what
                               gets printed - the print shop needs every pixel,
                               so it is stored and never overwritten.
                imageUrl       the largest screen copy (1600px WebP). What the
                               lightbox opens. Was the original, which meant
                               opening a photograph downloaded up to 25 MB.
                thumbnailUrl   the smallest copy (400px WebP). What a grid tile
                               loads. Was ALSO the original: a 15 MB file drawn
                               at 324 pixels wide, forty times a page.

              When no variants could be made every field falls back to the
              original and the behaviour is exactly what it was before.
            */
            imageUrl: largestVariant ?? stored.url,
            thumbnailUrl: smallestVariant ?? stored.url,
            originalUrl: stored.url,
            imageVariants: Object.keys(imageSet.variants).length > 0 ? imageSet.variants : null,
            orientation,
            width,
            height,
            dominantColor: '#141210',
            location: input.location ?? null,
            capturedAt: input.capturedAt ?? null,
            photoId: current.photoId,
            photoNumber: current.photoNumber,
            status,
            validation,
            reviewNote: null,
            reviewedBy: null,
            reviewedAt: null,
            views: 0,
            likes: 0,
            selections: 0,
            priceFrom: startingPrice(),
            featured: false,
            createdAt: now(),
            updatedAt: now(),
          });
        } catch (error) {
          if (attempt >= 4 || !isDuplicateKey(error)) throw error;
          // Another upload grabbed this number — reserve the next one.
          current = await allocatePhotoId(req.user!.id);
        }
      }
      throw new Error('Could not allocate a unique Photo ID.');
    };
    const artwork = await insertArtwork();
    if (stagedUrl) releaseStaged(stagedUrl);

    const uploaderProfile = await profileFor(req.user!.id);
      void sendUploadReceived(
        req.user!.email,
        uploaderProfile?.fullName ?? 'there',
        artwork.title,
      );

    await recordAudit({
      actor: { id: req.user!.id, email: req.user!.email },
      action: 'artwork.uploaded',
      entity: 'artwork',
      entityId: artwork.id,
      meta: { status },
      ip: req.ip,
    });

    // Advisories are things worth telling the artist but not worth blocking on
    // — the upload is already live, so these are notes, not errors.
    res.status(201).json({ ...artwork, advisories: notes });
  }),
);

// ── Single artwork ───────────────────────────────────────────────────────────

artworkRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const artwork = await db.artworks.byId(req.params.id);
    if (!artwork) throw notFound('That photograph');

    const viewer = req.user;
    const canSeeUnpublished =
      viewer && (viewer.id === artwork.artistId || isInternal(viewer.role));

    if (artwork.status !== 'approved' && !canSeeUnpublished) {
      throw notFound('That photograph');
    }

    // Deleted work is gone from the public site, its photographer's view
    // included - Recently Deleted is the one place it is shown. Staff still see it.
    if (artwork.status === 'deleted' && !(viewer && isInternal(viewer.role))) {
      throw notFound('That photograph');
    }

    // Counting a view should never delay or fail the response.
    void db.artworks.update(artwork.id, { views: artwork.views + 1 }).catch(() => undefined);

    const [withArtist] = await withArtists([artwork], viewer?.id);
    res.json(withArtist);
  }),
);

artworkRouter.get(
  '/:id/related',
  asyncHandler(async (req, res) => {
    const artwork = await db.artworks.byId(req.params.id);
    if (!artwork || artwork.status === 'deleted') throw notFound('That photograph');

    const limit = Math.min(24, Number(req.query.limit ?? 8));
    const pool = await db.artworks.find({ where: { status: 'approved' } });

    const scored = pool
      .filter((candidate) => candidate.id !== artwork.id)
      .map((candidate) => {
        let score = 0;
        if (candidate.category === artwork.category) score += 3;
        score += candidate.mood.filter((mood) => artwork.mood.includes(mood)).length;
        if (candidate.artistId === artwork.artistId) score += 2;
        score += candidate.colors.filter((color) => artwork.colors.includes(color)).length * 0.5;
        return { candidate, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || popularity(b.candidate) - popularity(a.candidate))
      .slice(0, limit)
      .map((entry) => entry.candidate);

    res.json(await withArtists(scored, req.user?.id));
  }),
);

/**
 * Edit a photograph you published.
 *
 * Ownership is checked against the row rather than anything the client sent, so
 * a photographer who guesses another artist's id gets a 403 and no information
 * about whether that id exists. `requireRole('artist')` is not sufficient on its
 * own here — every artist passes it — which is why the `artistId` comparison
 * below is the check that matters.
 *
 * `validate(artworkEditSchema)` replaces a hand-rolled key filter that checked
 * field *names* against an allow-list and never looked at the values. The
 * allow-list survives in the schema, which now also enforces the same lengths,
 * enums and array bounds an upload has to satisfy — an edit could otherwise put
 * a photograph into a state the upload form would have rejected.
 *
 * A rejected review is deliberately editable: fixing the title or location a
 * moderator objected to is exactly what a photographer should be able to do.
 * Only the image is fixed, and it is not a field here.
 */
/*
  The camera's own date for one of your photographs, read from the original
  file's EXIF, for the Studio to offer as a suggestion. Nothing is stored: the
  date only reaches `capturedAt` when the photographer saves it through PATCH
  below. Same ownership rule as editing.
*/
artworkRouter.get(
  '/:id/capture-date',
  requireAuth,
  requireRole('artist'),
  asyncHandler(async (req, res) => {
    const artwork = await db.artworks.byId(req.params.id);
    if (!artwork) throw notFound('That photograph');
    if (artwork.artistId !== req.user!.id) throw forbidden('That is not your photograph.');
    res.json(await suggestCaptureDate(artwork.originalUrl || artwork.imageUrl));
  }),
);

artworkRouter.patch(
  '/:id',
  requireAuth,
  requireRole('artist'),
  validate(artworkEditSchema),
  asyncHandler(async (req, res) => {
    const artwork = await db.artworks.byId(req.params.id);
    if (!artwork) throw notFound('That photograph');
    if (artwork.artistId !== req.user!.id) throw forbidden('That is not your photograph.');
    if (artwork.status === 'deleted') {
      throw conflict('That photograph is in Recently Deleted. Recover it before editing it.');
    }

    const patch = { ...(req.valid as Record<string, unknown>) };

    /*
      A capture date arrives as the day the photographer chose and is stored as
      midnight UTC of that day - the form every existing capture date already
      has - so Supabase and the in-memory store hand back the same thing.
    */
    if (typeof patch.capturedAt === 'string') patch.capturedAt = `${patch.capturedAt}T00:00:00.000Z`;

    /*
      The Explore map pin follows the location. A new place typed without a pin
      is looked up; when the lookup finds nothing the pin is cleared, never left
      pointing at the place the photograph used to say.
    */
    if (typeof patch.location === 'string' && patch.latitude === undefined && patch.location !== artwork.location) {
      const [place] = await searchPlaces(patch.location, 1);
      patch.latitude = place?.latitude ?? null;
      patch.longitude = place?.longitude ?? null;
    }

    const updated = await db.artworks.update(artwork.id, { ...patch, updatedAt: now() });

    await recordAudit({
      actor: { id: req.user!.id, email: req.user!.email },
      action: 'artwork.edited',
      entity: 'artwork',
      entityId: artwork.id,
      // Which fields moved, not what they now say — the audit trail should not
      // become a second copy of every description on the site.
      meta: { fields: Object.keys(patch) },
      ip: req.ip,
    });

    res.json(updated);
  }),
);

/*
  Delete your own photograph: it leaves the public site at once and waits in
  Recently Deleted for 17 days. Nothing is destroyed here - the row and its
  files stay, because a recovery must bring back the original, and the piece
  may already appear on an invoice. The nightly purge does the rest.

  The photograph is identified by the URL and the photographer by the session.
  There is no body: no date, expiry or artist id is read from the client.
*/
artworkRouter.delete(
  '/:id',
  requireAuth,
  requireRole('artist'),
  asyncHandler(async (req, res) => {
    const { artwork, recoverableUntil } = await deleteArtwork(req.params.id, {
      id: req.user!.id,
      email: req.user!.email,
    });
    res.json({ ok: true, id: artwork.id, status: artwork.status, deletedAt: artwork.deletedAt, recoverableUntil });
  }),
);

artworkRouter.post(
  '/:id/recover',
  requireAuth,
  requireRole('artist'),
  asyncHandler(async (req, res) => {
    const artwork = await recoverArtwork(req.params.id, { id: req.user!.id, email: req.user!.email });
    res.json(artwork);
  }),
);
