import { Router, type RequestHandler } from 'express';
import {
  commentModerationSchema,
  insightsQuerySchema,
  installationCreateSchema,
  installationListQuerySchema,
  installationUpdateSchema,
  locationInputSchema,
  locationUpdateSchema,
  themeInputSchema,
  themeUpdateSchema,
  type InstallationCreateInput,
  type InstallationUpdateInput,
  type LocationInput,
  type ThemeInput,
} from '@artinu/shared';
import { z } from 'zod';
import { asyncHandler, requireAuth, requireModule, requirePermission, validate } from '@/middleware/index';
import { moderateComment, recentComments } from '@/services/community.service';
import { communityInsights } from '@/services/community-insights.service';
import { createTheme, deleteTheme, listThemeSummaries, updateTheme } from '@/services/community-themes.service';
import {
  adminGetLocation,
  adminListInstallations,
  adminListLocations,
  createInstallations,
  createLocation,
  deleteInstallation,
  deleteLocation,
  installableLocations,
  installationHistory,
  updateInstallation,
  updateLocation,
} from '@/services/location.service';
import { notFound } from '@/utils/errors';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idParam =
  (what: string): RequestHandler =>
  (req, _res, next) =>
    UUID.test(req.params.id ?? '') ? next() : next(notFound(what));

/*
  Every route below is authorised here, on the server: the Console hides what a
  role cannot use, but hiding is not the control. Module first (ROLE_MODULES),
  then the action (ROLE_PERMISSIONS); a manager is further held to their branch
  inside the location service.
*/

// ── Locations ───────────────────────────────────────────────────────────────

export const locationAdminRouter = Router();
locationAdminRouter.use(requireAuth, requireModule('locations'));

locationAdminRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await adminListLocations(req.user!));
  }),
);

/** The locations this person may install photographs in. */
locationAdminRouter.get(
  '/installable',
  requirePermission('installations.manage'),
  asyncHandler(async (req, res) => {
    res.json(await installableLocations(req.user!));
  }),
);

locationAdminRouter.get(
  '/:id',
  idParam('That location'),
  asyncHandler(async (req, res) => {
    res.json(await adminGetLocation(req.params.id!, req.user!));
  }),
);

locationAdminRouter.post(
  '/',
  requirePermission('locations.manage'),
  validate(locationInputSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await createLocation(req.valid as LocationInput, req.user!));
  }),
);

locationAdminRouter.patch(
  '/:id',
  requirePermission('locations.manage'),
  idParam('That location'),
  validate(locationUpdateSchema),
  asyncHandler(async (req, res) => {
    res.json(await updateLocation(req.params.id!, req.valid as Partial<LocationInput>, req.user!));
  }),
);

locationAdminRouter.delete(
  '/:id',
  requirePermission('locations.delete'),
  idParam('That location'),
  asyncHandler(async (req, res) => {
    await deleteLocation(req.params.id!, req.user!);
    res.status(204).end();
  }),
);

// ── Installations (ARTINU in Spaces) ────────────────────────────────────────

export const installationAdminRouter = Router();
installationAdminRouter.use(requireAuth, requireModule('locations'), requirePermission('installations.manage'));

installationAdminRouter.get(
  '/',
  validate(installationListQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await adminListInstallations(req.valid as z.infer<typeof installationListQuerySchema>, req.user!));
  }),
);

installationAdminRouter.post(
  '/',
  validate(installationCreateSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await createInstallations(req.valid as InstallationCreateInput, req.user!));
  }),
);

installationAdminRouter.patch(
  '/:id',
  idParam('That installation'),
  validate(installationUpdateSchema),
  asyncHandler(async (req, res) => {
    res.json(await updateInstallation(req.params.id!, req.valid as InstallationUpdateInput, req.user!));
  }),
);

installationAdminRouter.delete(
  '/:id',
  idParam('That installation'),
  asyncHandler(async (req, res) => {
    await deleteInstallation(req.params.id!, req.user!);
    res.status(204).end();
  }),
);

installationAdminRouter.get(
  '/:id/history',
  idParam('That installation'),
  asyncHandler(async (req, res) => {
    res.json(await installationHistory(req.params.id!, req.user!));
  }),
);

// ── Community: themes, moderation, insights ─────────────────────────────────

export const communityAdminRouter = Router();
communityAdminRouter.use(requireAuth, requireModule('community'));

communityAdminRouter.get(
  '/themes',
  requirePermission('community.manage'),
  asyncHandler(async (_req, res) => {
    res.json(await listThemeSummaries({ includeUnpublished: true }));
  }),
);

communityAdminRouter.post(
  '/themes',
  requirePermission('community.manage'),
  validate(themeInputSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await createTheme(req.valid as ThemeInput));
  }),
);

communityAdminRouter.patch(
  '/themes/:id',
  requirePermission('community.manage'),
  idParam('That theme'),
  validate(themeUpdateSchema),
  asyncHandler(async (req, res) => {
    res.json(await updateTheme(req.params.id!, req.valid as Partial<ThemeInput>));
  }),
);

communityAdminRouter.delete(
  '/themes/:id',
  requirePermission('community.manage'),
  idParam('That theme'),
  asyncHandler(async (req, res) => {
    res.json(await deleteTheme(req.params.id!));
  }),
);

communityAdminRouter.get(
  '/comments',
  requirePermission('community.moderate'),
  asyncHandler(async (_req, res) => {
    res.json(await recentComments());
  }),
);

communityAdminRouter.patch(
  '/comments/:id',
  requirePermission('community.moderate'),
  idParam('That comment'),
  validate(commentModerationSchema),
  asyncHandler(async (req, res) => {
    const { status } = req.valid as z.infer<typeof commentModerationSchema>;
    res.json(await moderateComment(req.params.id!, status, req.user!));
  }),
);

communityAdminRouter.get(
  '/insights',
  requirePermission('community.insights'),
  validate(insightsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await communityInsights((req.valid as z.infer<typeof insightsQuerySchema>).days));
  }),
);
