import { Router } from 'express';
import { asyncHandler } from '@/middleware/index';
import { renderBillingPdf } from '@/services/billing-pdf.service';
import { getBillingInvoice, getBillingSettings, isInvoiceLinkCode } from '@/services/billing.service';
import { notFound } from '@/utils/errors';

/**
 * The soft copy behind the QR printed on every invoice: no sign-in, but only
 * with the code made for that invoice (billing.service invoiceLinkCode). A
 * wrong or missing code is the same 404 as an invoice that does not exist.
 * artinu.in/invoice/:id/:code passes the request on to here.
 */
export const invoiceCopyRouter = Router();

const ID = /^[A-Za-z0-9-]{8,64}$/;
const CODE = /^[A-Za-z0-9_-]{24}$/;

invoiceCopyRouter.get(
  '/:id/:code',
  asyncHandler(async (req, res) => {
    const id = req.params.id ?? '';
    const code = req.params.code ?? '';
    if (!ID.test(id) || !CODE.test(code) || !isInvoiceLinkCode(id, code)) throw notFound('That invoice');
    const [invoice, settings] = await Promise.all([getBillingInvoice(id), getBillingSettings()]);
    const pdf = await renderBillingPdf(invoice, settings);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${invoice.number}.pdf"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.send(pdf);
  }),
);
