import { Router, type RequestHandler } from 'express';
import {
  commentInputSchema,
  discoveryQuerySchema,
  feedQuerySchema,
  inSpacesQuerySchema,
  mapQuerySchema,
  placeSearchSchema,
  themeSubmissionSchema,
  type DiscoveryQuery,
  type FeedQuery,
  type GalleryCategory,
  type LocationCategory,
} from '@artinu/shared';
import { z } from 'zod';
import { apiLimiter, asyncHandler, requireAuth, requireRole, validate } from '@/middleware/index';
import {
  addComment,
  appreciate,
  appreciationState,
  deleteOwnComment,
  feed,
  listComments,
  myActivity,
  postDetail,
  recordProfileVisit,
  viewerFrom,
  withdrawAppreciation,
} from '@/services/community.service';
import { discoverPhotographers, discoveryGroups, sidebar } from '@/services/community-discovery.service';
import { photographerInsights } from '@/services/community-insights.service';
import { listThemeSummaries, submitToTheme, themeDetail, withdrawSubmission } from '@/services/community-themes.service';
import { searchPlaces } from '@/services/geocode.service';
import { inSpaces, locationDetail, mapData } from '@/services/location.service';
import { notFound } from '@/utils/errors';

/**
 * The photographer community, the Explore map and ARTINU in Spaces.
 *
 * Public reads work signed out - the feed, discovery, the map, the spaces and
 * appreciating - and every answer is personalised (what you appreciated, saved
 * or follow), so none of it may sit in a shared cache.
 */
export const communityRouter = Router();

communityRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A malformed id is a missing record, not a database error. */
const uuidParam =
  (name: string, what: string): RequestHandler =>
  (req, _res, next) =>
    UUID.test(req.params[name] ?? '') ? next() : next(notFound(what));

// ── Feed and posts ──────────────────────────────────────────────────────────

communityRouter.get(
  '/feed',
  validate(feedQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await feed(req.valid as FeedQuery, viewerFrom(req)));
  }),
);

communityRouter.get(
  '/posts/:artworkId',
  uuidParam('artworkId', 'That photograph'),
  asyncHandler(async (req, res) => {
    res.json(await postDetail(req.params.artworkId!, viewerFrom(req)));
  }),
);

communityRouter.get(
  '/posts/:artworkId/appreciation',
  uuidParam('artworkId', 'That photograph'),
  asyncHandler(async (req, res) => {
    res.json(await appreciationState(req.params.artworkId!, viewerFrom(req)));
  }),
);

/** APPRECIATE - signed in or not. Idempotent: appreciating twice changes nothing. */
communityRouter.post(
  '/posts/:artworkId/appreciation',
  uuidParam('artworkId', 'That photograph'),
  asyncHandler(async (req, res) => {
    res.json(await appreciate(req.params.artworkId!, viewerFrom(req)));
  }),
);

communityRouter.delete(
  '/posts/:artworkId/appreciation',
  uuidParam('artworkId', 'That photograph'),
  asyncHandler(async (req, res) => {
    res.json(await withdrawAppreciation(req.params.artworkId!, viewerFrom(req)));
  }),
);

communityRouter.get(
  '/posts/:artworkId/comments',
  uuidParam('artworkId', 'That photograph'),
  asyncHandler(async (req, res) => {
    res.json(await listComments(req.params.artworkId!, viewerFrom(req)));
  }),
);

communityRouter.post(
  '/posts/:artworkId/comments',
  requireAuth,
  uuidParam('artworkId', 'That photograph'),
  validate(commentInputSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await addComment(req.params.artworkId!, viewerFrom(req), (req.valid as { body: string }).body));
  }),
);

communityRouter.delete(
  '/comments/:commentId',
  requireAuth,
  uuidParam('commentId', 'That comment'),
  asyncHandler(async (req, res) => {
    await deleteOwnComment(req.params.commentId!, viewerFrom(req));
    res.status(204).end();
  }),
);

// ── Photographers ───────────────────────────────────────────────────────────

communityRouter.get(
  '/photographers',
  validate(discoveryQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await discoverPhotographers(req.valid as DiscoveryQuery, viewerFrom(req)));
  }),
);

communityRouter.get(
  '/photographers/groups',
  asyncHandler(async (req, res) => {
    res.json(await discoveryGroups(viewerFrom(req)));
  }),
);

/** A profile visit - once per visitor per day; the photographer's own never counts. */
communityRouter.post(
  '/photographers/:artistId/visit',
  uuidParam('artistId', 'That photographer'),
  asyncHandler(async (req, res) => {
    await recordProfileVisit(req.params.artistId!, viewerFrom(req));
    res.status(204).end();
  }),
);

communityRouter.get(
  '/sidebar',
  asyncHandler(async (req, res) => {
    res.json(await sidebar(viewerFrom(req)));
  }),
);

// ── Map and spaces ──────────────────────────────────────────────────────────

communityRouter.get(
  '/map',
  validate(mapQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await mapData(req.valid as { category?: GalleryCategory; q?: string }, viewerFrom(req)));
  }),
);

/** Places with coordinates, for map search and the location form. An outbound call, so rate limited. */
communityRouter.get(
  '/places',
  apiLimiter,
  validate(placeSearchSchema, 'query'),
  asyncHandler(async (req, res) => {
    const { q, limit } = req.valid as z.infer<typeof placeSearchSchema>;
    res.json(await searchPlaces(q, limit));
  }),
);

communityRouter.get(
  '/locations/:slug',
  asyncHandler(async (req, res) => {
    res.json(await locationDetail(req.params.slug!, viewerFrom(req)));
  }),
);

communityRouter.get(
  '/in-spaces',
  validate(inSpacesQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await inSpaces(req.valid as { category?: LocationCategory; city?: string; artist?: string }));
  }),
);

// ── Themes ──────────────────────────────────────────────────────────────────

communityRouter.get(
  '/themes',
  asyncHandler(async (_req, res) => {
    res.json(await listThemeSummaries());
  }),
);

communityRouter.get(
  '/themes/:slug',
  asyncHandler(async (req, res) => {
    res.json(await themeDetail(req.params.slug!, viewerFrom(req)));
  }),
);

communityRouter.post(
  '/themes/:themeId/entries',
  requireAuth,
  uuidParam('themeId', 'That theme'),
  validate(themeSubmissionSchema),
  asyncHandler(async (req, res) => {
    const { artworkId, note } = req.valid as z.infer<typeof themeSubmissionSchema>;
    res.status(201).json(await submitToTheme(req.params.themeId!, req.user!, artworkId, note));
  }),
);

communityRouter.delete(
  '/themes/:themeId/entries/:artworkId',
  requireAuth,
  uuidParam('themeId', 'That theme'),
  uuidParam('artworkId', 'That entry'),
  asyncHandler(async (req, res) => {
    await withdrawSubmission(req.params.themeId!, req.user!, req.params.artworkId!);
    res.status(204).end();
  }),
);

// ── Yours ───────────────────────────────────────────────────────────────────

communityRouter.get(
  '/me/activity',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await myActivity(req.user!));
  }),
);

communityRouter.get(
  '/me/insights',
  requireRole('artist'),
  asyncHandler(async (req, res) => {
    res.json(await photographerInsights(req.user!));
  }),
);
