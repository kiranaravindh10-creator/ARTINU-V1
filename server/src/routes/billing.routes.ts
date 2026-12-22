import {
  billingInvoiceCreateSchema,
  billingInvoiceUpdateSchema,
  billingListQuerySchema,
  billingSettingsSchema,
  billingStatusSchema,
  type BillingInvoiceInput,
  type BillingListQuery,
  type BillingSettingsInput,
  type BillingStatusInput,
} from '@artinu/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { asyncHandler, requireAuth, requireModule, requirePermission, validate } from '@/middleware/index';
import { renderBillingPdf } from '@/services/billing-pdf.service';
import {
  billingOrderOptions,
  createBillingInvoice,
  getBillingInvoice,
  getBillingSettings,
  listBillingInvoices,
  nextBillingInfo,
  saveBillingSettings,
  setBillingStatus,
  updateBillingInvoice,
} from '@/services/billing.service';
import { notFound } from '@/utils/errors';

/*
  Console > Billing. Authorised here, on the server: module first, then the
  action. CEO, manager and accounts prepare invoices; the numbering and the
  payment details printed on them are accounts' and the CEO's.
*/

export const billingRouter = Router();
billingRouter.use(requireAuth, requireModule('billing'), requirePermission('billing.manage'));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idParam: RequestHandler = (req, _res, next) => (UUID.test(req.params.id ?? '') ? next() : next(notFound('That invoice')));
const actor = (req: Parameters<RequestHandler>[0]) => ({ id: req.user!.id, email: req.user!.email });

billingRouter.get(
  '/',
  validate(billingListQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await listBillingInvoices(req.valid as BillingListQuery));
  }),
);

/** Orders a bill can be raised for (the "For order" picker). */
billingRouter.get(
  '/order-options',
  asyncHandler(async (_req, res) => {
    res.json({ orders: await billingOrderOptions() });
  }),
);

billingRouter.get(
  '/next',
  validate(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      clientId: z.string().uuid().optional(),
      name: z.string().max(160).optional(),
      phone: z.string().max(40).optional(),
    }),
    'query',
  ),
  asyncHandler(async (req, res) => {
    const query = req.valid as { date?: string; clientId?: string; name?: string; phone?: string };
    res.json(await nextBillingInfo({ invoiceDate: query.date, clientId: query.clientId, name: query.name, phone: query.phone }));
  }),
);

billingRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    res.json(await getBillingSettings());
  }),
);

billingRouter.put(
  '/settings',
  requirePermission('billing.settings'),
  validate(billingSettingsSchema),
  asyncHandler(async (req, res) => {
    res.json(await saveBillingSettings(actor(req), req.valid as BillingSettingsInput));
  }),
);

billingRouter.post(
  '/',
  validate(billingInvoiceCreateSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await createBillingInvoice(actor(req), req.valid as BillingInvoiceInput));
  }),
);

billingRouter.get(
  '/:id',
  idParam,
  asyncHandler(async (req, res) => {
    res.json(await getBillingInvoice(req.params.id!));
  }),
);

billingRouter.put(
  '/:id',
  idParam,
  validate(billingInvoiceUpdateSchema),
  asyncHandler(async (req, res) => {
    res.json(await updateBillingInvoice(actor(req), req.params.id!, req.valid as BillingInvoiceInput));
  }),
);

billingRouter.post(
  '/:id/status',
  idParam,
  validate(billingStatusSchema),
  asyncHandler(async (req, res) => {
    res.json(await setBillingStatus(actor(req), req.params.id!, req.valid as BillingStatusInput));
  }),
);

billingRouter.get(
  '/:id/pdf',
  idParam,
  asyncHandler(async (req, res) => {
    const [invoice, settings] = await Promise.all([getBillingInvoice(req.params.id!), getBillingSettings()]);
    const pdf = await renderBillingPdf(invoice, settings);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.number}.pdf"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdf);
  }),
);
