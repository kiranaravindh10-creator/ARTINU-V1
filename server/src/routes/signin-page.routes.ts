import {
  signinSettingsSchema,
  signinSlideCreateSchema,
  signinSlideOrderSchema,
  signinSlideUpdateSchema,
  type SigninSettingsInput,
  type SigninSlideCreateInput,
  type SigninSlideUpdateInput,
} from '@artinu/shared';
import { Router, type Request, type RequestHandler } from 'express';
import { asyncHandler, requireModule, requirePermission, validate } from '@/middleware/index';
import * as signin from '@/services/signin-page.service';
import { notFound } from '@/utils/errors';

/** What the public sign-in page shows: active slides of approved photographs, and the background. */
export const signinPageRouter = Router();

signinPageRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await signin.publicSigninPage());
  }),
);

/**
 * Console → Sign-in page. The CEO and managers manage the carousel
 * (`signin.slides`); the background and timing are the CEO's (`signin.settings`).
 * Both sit inside the `content` module, beside the homepage editor.
 */
export const signinPageAdminRouter = Router();
signinPageAdminRouter.use(requireModule('content'));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A malformed id is a slide that does not exist, not a database error. */
const slideId: RequestHandler = (req, _res, next) => (UUID.test(req.params.id ?? '') ? next() : next(notFound('That slide')));
const actor = (req: Request) => ({ id: req.user!.id, email: req.user!.email });

signinPageAdminRouter.get(
  '/slides',
  requirePermission('signin.slides'),
  asyncHandler(async (_req, res) => {
    res.json(await signin.listSlides());
  }),
);

signinPageAdminRouter.post(
  '/slides',
  requirePermission('signin.slides'),
  validate(signinSlideCreateSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await signin.addSlide(actor(req), req.valid as SigninSlideCreateInput));
  }),
);

// Before `/slides/:id`, which would otherwise read "order" as an id.
signinPageAdminRouter.put(
  '/slides/order',
  requirePermission('signin.slides'),
  validate(signinSlideOrderSchema),
  asyncHandler(async (req, res) => {
    res.json(await signin.reorderSlides(actor(req), (req.valid as { ids: string[] }).ids));
  }),
);

signinPageAdminRouter.patch(
  '/slides/:id',
  requirePermission('signin.slides'),
  slideId,
  validate(signinSlideUpdateSchema),
  asyncHandler(async (req, res) => {
    res.json(await signin.updateSlide(actor(req), req.params.id, req.valid as SigninSlideUpdateInput));
  }),
);

signinPageAdminRouter.delete(
  '/slides/:id',
  requirePermission('signin.slides'),
  slideId,
  asyncHandler(async (req, res) => {
    await signin.removeSlide(actor(req), req.params.id);
    res.status(204).end();
  }),
);

// Managers read the settings - the preview needs the timing and background -
// but only the CEO changes them.
signinPageAdminRouter.get(
  '/settings',
  requirePermission('signin.slides', 'signin.settings'),
  asyncHandler(async (_req, res) => {
    res.json(await signin.getSettings());
  }),
);

signinPageAdminRouter.put(
  '/settings',
  requirePermission('signin.settings'),
  validate(signinSettingsSchema),
  asyncHandler(async (req, res) => {
    res.json(await signin.saveSettings(actor(req), req.valid as SigninSettingsInput));
  }),
);
