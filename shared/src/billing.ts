import { z } from 'zod';
import { fromPaise, isMoneyAmount, toPaise } from './money.js';

/**
 * Billing: the invoices ARTINU prepares and sends by hand - the monthly bill
 * for a subscription, a one-off frame, a home-decor single frame - from the
 * Console, as a PDF pack (migration 023).
 *
 * ── Why a list of its own ───────────────────────────────────────────────────
 *
 * The invoices in Finance are issued automatically from an order once it is
 * paid or put on credit. A monthly subscription bill is not a new order; it is
 * the same wall, billed again. So these live in their own register, numbered
 * in their own series, and Accounts marks each one paid or unpaid. Nothing here
 * touches orders, payments or the Finance register.
 *
 * ── The number ──────────────────────────────────────────────────────────────
 *
 *   ART BLR 12 26 10058
 *   │   │   │  │  └ running number - one series across every month, from 10001
 *   │   │   │  └ year of the invoice date
 *   │   │   └ month of the invoice date
 *   │   └ branch code
 *   └ prefix
 *
 * A number is never reused: a mistaken invoice is cancelled, not deleted, so
 * the series an accountant reads has no gaps they cannot explain.
 *
 * ── The pack ────────────────────────────────────────────────────────────────
 *
 * One PDF: the service terms and conditions (on a client's first invoice, or
 * whenever staff tick it), the thank-you letter, then the invoice itself.
 */

export const BILLING_STATUSES = ['unpaid', 'paid', 'cancelled'] as const;
export type BillingStatus = (typeof BILLING_STATUSES)[number];

export const BILLING_STATUS_LABELS: Record<BillingStatus, string> = {
  unpaid: 'Unpaid',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

export const BILLING_PAYMENT_METHODS = ['upi', 'bank_transfer', 'cash', 'cheque', 'other'] as const;
export type BillingPaymentMethod = (typeof BILLING_PAYMENT_METHODS)[number];

export const BILLING_PAYMENT_METHOD_LABELS: Record<BillingPaymentMethod, string> = {
  upi: 'UPI',
  bank_transfer: 'Bank transfer',
  cash: 'Cash',
  cheque: 'Cheque',
  other: 'Other',
};

/** Frame sizes offered on a line - free text is allowed too, for a size made once. */
export const BILLING_FRAME_SIZES = ['A4', 'A3', 'A2', 'A1'] as const;

/** Plans the Console suggests; the field takes anything. */
export const BILLING_PLAN_SUGGESTIONS = [
  'Single frame A2 home decor',
  'Single frame A3',
  'Set of 12 A4 frames',
  'Café wall - monthly rotation',
] as const;

export interface BillTo {
  /** The client or venue - "Nib & Nosh Cafe", or a person for a home. */
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  pin: string | null;
}

export interface BillingLine {
  id: string;
  /** A photograph from the catalogue, or a charge with no photograph (plan fee, delivery). */
  kind: 'photo' | 'charge';
  artworkId: string | null;
  /** The photograph's ID as printed on its frame - NGI004. Copied, so the invoice keeps it. */
  photoCode: string | null;
  photoTitle: string | null;
  photographer: string | null;
  /** What the line is for - "Single frame home decor", "A3 frame". */
  description: string;
  /** A4 / A3 / A2, or free text. */
  frameSize: string | null;
  unitPrice: number;
  quantity: number;
  amount: number;
}

export interface BillingInvoice {
  id: string;
  number: string;
  /** The running number - 10058. */
  sequence: number;
  branchCode: string;
  /** The Console client this was billed to, when it was picked from the list. */
  clientId: string | null;
  /**
   * The Console order this bill is for, if any. Finance then counts the bill in
   * that order's place (the bill's total is what the customer actually owes),
   * and money already recorded against the order is not counted twice.
   */
  orderId?: string | null;
  billTo: BillTo;
  plan: string | null;
  /** YYYY-MM-DD */
  invoiceDate: string;
  dueDate: string | null;
  installedOn: string | null;
  lines: BillingLine[];
  subtotal: number;
  discount: number;
  total: number;
  status: BillingStatus;
  paidAt: string | null;
  paymentMethod: BillingPaymentMethod | null;
  paymentNote: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  includeLetter: boolean;
  includeTerms: boolean;
  /** Internal - never printed. */
  notes: string | null;
  createdBy: string | null;
  createdByEmail: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** What the PDF prints about ARTINU. Edited in Console by Accounts or the CEO. */
export interface BillingSettings {
  prefix: string;
  branchCode: string;
  /** The running number the next invoice takes, unless a higher one is already used. */
  nextSequence: number;
  cityLine: string;
  email: string;
  website: string;
  phone: string;
  upiId: string | null;
  payeeName: string;
  /**
   * Net banking (NEFT / IMPS / RTGS), printed below the UPI ID when the bank,
   * the account number and the IFSC are all set.
   */
  bankName: string | null;
  accountHolder: string | null;
  accountNumber: string | null;
  ifsc: string | null;
  /** Days from the invoice date to the due date, when none is given. 0 = due the same day. */
  dueDays: number;
  signatoryName: string;
  signatoryTitle: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

export const DEFAULT_BILLING_SETTINGS: Omit<BillingSettings, 'updatedBy' | 'updatedAt'> = {
  prefix: 'ART',
  branchCode: 'BLR',
  nextSequence: 10058,
  cityLine: 'Bengaluru, Karnataka',
  email: 'hello@artinu.in',
  website: 'artinu.in',
  phone: '',
  upiId: null,
  payeeName: 'ARTINU',
  bankName: null,
  accountHolder: null,
  accountNumber: null,
  ifsc: null,
  dueDays: 0,
  signatoryName: 'S R Kiran Aravindh',
  signatoryTitle: 'Founder, ARTINU',
};

/** ART + BLR + 12 + 26 + 10058 → ARTBLR122610058 */
export function billingNumber(prefix: string, branchCode: string, invoiceDate: string, sequence: number): string {
  const [year, month] = invoiceDate.split('-');
  return `${prefix}${branchCode}${(month ?? '').padStart(2, '0')}${(year ?? '').slice(-2)}${sequence}`;
}

/** Lines and totals, worked in paise - the browser previews with this and the server stores it. */
export function priceBillingLines(
  lines: Array<{ unitPrice: number; quantity: number }>,
  discount = 0,
): { amounts: number[]; subtotal: number; discount: number; total: number } {
  const amounts = lines.map((line) => Math.trunc(line.quantity) * toPaise(line.unitPrice));
  const subtotal = amounts.reduce((sum, value) => sum + value, 0);
  const off = Math.min(toPaise(discount), subtotal);
  return {
    amounts: amounts.map(fromPaise),
    subtotal: fromPaise(subtotal),
    discount: fromPaise(off),
    total: fromPaise(subtotal - off),
  };
}

// ── Schemas ──────────────────────────────────────────────────────────────────

const money = z.coerce
  .number()
  .refine((value) => isMoneyAmount(value), 'Enter an amount in rupees, with at most two decimals')
  .refine((value) => value <= 10_000_000, 'That amount is too large');

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value ? value : null));

export const billToSchema = z.object({
  name: z.string().trim().min(1, 'Who is this invoice to?').max(160),
  contactName: optionalText(120),
  phone: optionalText(40),
  email: z
    .string()
    .trim()
    .max(160)
    .email('That email does not look right')
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null))
    .transform((value) => value || null),
  addressLine1: optionalText(200),
  addressLine2: optionalText(200),
  city: optionalText(80),
  state: optionalText(80),
  pin: optionalText(12),
});

export const billingLineInputSchema = z
  .object({
    kind: z.enum(['photo', 'charge']),
    artworkId: z.string().uuid().nullable().optional(),
    description: z.string().trim().min(1, 'Describe the line').max(160),
    frameSize: optionalText(40),
    unitPrice: money,
    quantity: z.coerce.number().int('Whole frames only').min(1, 'At least one').max(1000),
  })
  .refine((line) => line.kind === 'charge' || Boolean(line.artworkId), {
    message: 'Choose the photograph',
    path: ['artworkId'],
  });

export const billingInvoiceCreateSchema = z
  .object({
    clientId: z.string().uuid().nullable().optional(),
    orderId: z.string().uuid().nullable().optional(),
    billTo: billToSchema,
    plan: optionalText(160),
    invoiceDate: isoDate,
    dueDate: isoDate.nullable().optional(),
    installedOn: isoDate.nullable().optional(),
    lines: z.array(billingLineInputSchema).min(1, 'Add at least one line').max(60),
    discount: money.default(0),
    includeLetter: z.boolean().default(true),
    /** Left out, the server decides: true on the client's first invoice. */
    includeTerms: z.boolean().optional(),
    notes: optionalText(2000),
  })
  .refine((input) => !input.dueDate || input.dueDate >= input.invoiceDate, {
    message: 'The due date cannot be before the invoice date',
    path: ['dueDate'],
  });

/** Editing keeps the number; only an unpaid invoice can be edited. */
export const billingInvoiceUpdateSchema = billingInvoiceCreateSchema;

export const billingStatusSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('paid'),
    paidAt: isoDate.optional(),
    paymentMethod: z.enum(BILLING_PAYMENT_METHODS).optional(),
    paymentNote: optionalText(300),
  }),
  z.object({ status: z.literal('unpaid') }),
  z.object({ status: z.literal('cancelled'), reason: z.string().trim().min(3, 'Say why it is cancelled').max(300) }),
]);

export const billingListQuerySchema = z.object({
  status: z.enum(BILLING_STATUSES).optional(),
  q: z.string().trim().max(120).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const billingSettingsSchema = z.object({
  prefix: z.string().trim().regex(/^[A-Z]{2,6}$/, 'Two to six capital letters'),
  branchCode: z.string().trim().regex(/^[A-Z]{2,6}$/, 'Two to six capital letters'),
  nextSequence: z.coerce.number().int().min(1).max(99_999_999),
  cityLine: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(160),
  website: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40),
  upiId: z
    .string()
    .trim()
    .max(80)
    .regex(/^[\w.\-]+@[\w.\-]+$/, 'A UPI ID looks like name@bank')
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null))
    .transform((value) => value || null),
  payeeName: z.string().trim().min(1).max(80),
  bankName: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .optional()
    .transform((value) => value || null),
  accountHolder: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .optional()
    .transform((value) => value || null),
  accountNumber: z
    .string()
    .nullable()
    .optional()
    .transform((value) => (value ?? '').replace(/\s+/g, '') || null)
    .refine((value) => value === null || /^\d{9,18}$/.test(value), 'An account number is 9 to 18 digits'),
  ifsc: z
    .string()
    .nullable()
    .optional()
    .transform((value) => (value ?? '').trim().toUpperCase() || null)
    .refine((value) => value === null || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value), 'An IFSC looks like UTIB0000065'),
  dueDays: z.coerce.number().int().min(0).max(90),
  signatoryName: z.string().trim().min(1).max(120),
  signatoryTitle: z.string().trim().min(1).max(120),
});

export type BillingInvoiceInput = z.infer<typeof billingInvoiceCreateSchema>;
export type BillingStatusInput = z.infer<typeof billingStatusSchema>;
export type BillingListQuery = z.infer<typeof billingListQuerySchema>;
export type BillingSettingsInput = z.infer<typeof billingSettingsSchema>;
