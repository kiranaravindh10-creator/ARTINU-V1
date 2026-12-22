import {
  DEFAULT_BILLING_SETTINGS,
  billingNumber,
  priceBillingLines,
  type BillTo,
  type BillingInvoice,
  type BillingInvoiceInput,
  type BillingLine,
  type BillingListQuery,
  type BillingSettings,
  type BillingSettingsInput,
  type BillingStatusInput,
} from '@artinu/shared';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { env } from '@/config/env';
import { db, type BillingSettingsRecord } from '@/database/db';
import { recordAudit } from '@/services/audit.service';
import { badRequest, conflict, isUniqueViolation, notFound } from '@/utils/errors';

/**
 * Console > Billing - invoices prepared by hand (migration 023).
 *
 * The rules that matter to an accountant live here, not in the browser:
 *   · the number is allocated on the server, once, and never reused;
 *   · totals are recomputed from the lines in paise - a total is never read
 *     from a request;
 *   · each photograph's ID, title and photographer are copied onto the line
 *     when the invoice is made, so a later rename does not rewrite a bill
 *     that has already been sent;
 *   · only an unpaid invoice can be edited; a paid one is marked unpaid first,
 *     and a cancelled one stays cancelled.
 */

type Actor = { id: string; email: string };

const SETTINGS_ID = 'default';
const today = () => new Date().toISOString().slice(0, 10);

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const norm = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();
const digits = (value: string | null | undefined) => (value ?? '').replace(/\D/g, '').slice(-10);

// ── Settings ────────────────────────────────────────────────────────────────

function settingsOf(record: BillingSettingsRecord | null): BillingSettings {
  const { id: _id, ...stored } = (record ?? {}) as Partial<BillingSettingsRecord>;
  return {
    ...DEFAULT_BILLING_SETTINGS,
    ...Object.fromEntries(Object.entries(stored).filter(([, value]) => value !== undefined)),
    updatedBy: record?.updatedBy ?? null,
    updatedAt: record?.updatedAt ?? null,
  } as BillingSettings;
}

export async function getBillingSettings(): Promise<BillingSettings> {
  return settingsOf(await db.billingSettings.byId(SETTINGS_ID));
}

/** The highest running number already used in a branch series. */
async function highestSequence(branchCode: string): Promise<number> {
  const rows = await db.billingInvoices.find({ where: { branchCode } });
  return rows.reduce((max, row) => Math.max(max, Number(row.sequence) || 0), 0);
}

const logged = (key: string, value: unknown) =>
  key === 'accountNumber' && typeof value === 'string' && value ? `ending ${value.slice(-4)}` : value;

export async function saveBillingSettings(actor: Actor, input: BillingSettingsInput): Promise<BillingSettings> {
  const used = await highestSequence(input.branchCode);
  if (input.nextSequence <= used) {
    throw badRequest(`The next number has to be above ${used}, the highest already used.`, {
      nextSequence: [`Use ${used + 1} or higher`],
    });
  }
  const existing = await db.billingSettings.byId(SETTINGS_ID);
  const before = settingsOf(existing);
  const values = { ...input, updatedBy: actor.id, updatedAt: new Date().toISOString() };
  if (existing) await db.billingSettings.update(SETTINGS_ID, values);
  else await db.billingSettings.insert({ id: SETTINGS_ID, ...values } as BillingSettingsRecord);

  const changed = (Object.keys(input) as (keyof BillingSettingsInput)[]).filter((key) => input[key] !== before[key]);
  await recordAudit({
    actor,
    action: 'billing.settings_updated',
    entity: 'billing_settings',
    entityId: SETTINGS_ID,
    meta: {
      changed,
      // The account number goes into the log as its last four digits only.
      before: Object.fromEntries(changed.map((key) => [key, logged(key, before[key])])),
      after: Object.fromEntries(changed.map((key) => [key, logged(key, input[key])])),
    },
  });
  return getBillingSettings();
}

// ── Reading ─────────────────────────────────────────────────────────────────

/** Numbers from the database arrive as numbers or numeric strings; the API sends numbers. */
function clean(row: BillingInvoice): BillingInvoice {
  return {
    ...row,
    sequence: Number(row.sequence),
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    total: Number(row.total),
    lines: (row.lines ?? []).map((line) => ({ ...line, unitPrice: Number(line.unitPrice), amount: Number(line.amount), quantity: Number(line.quantity) })),
  };
}

const newestFirst = (a: BillingInvoice, b: BillingInvoice) =>
  b.invoiceDate.localeCompare(a.invoiceDate) || Number(b.sequence) - Number(a.sequence);

export interface BillingListResult {
  items: BillingInvoice[];
  summary: { unpaidCount: number; unpaidTotal: number; paidThisMonth: number; count: number };
}

export async function listBillingInvoices(query: BillingListQuery): Promise<BillingListResult> {
  const all = (await db.billingInvoices.find()).map(clean);
  const term = norm(query.q);
  const termDigits = digits(query.q);
  const items = all
    .filter((row) => !query.status || row.status === query.status)
    .filter((row) => !query.from || row.invoiceDate >= query.from)
    .filter((row) => !query.to || row.invoiceDate <= query.to)
    .filter((row) => {
      if (!term) return true;
      const haystack = [row.number, row.billTo.name, row.billTo.contactName, row.billTo.email, row.plan, ...row.lines.flatMap((line) => [line.photoCode, line.photoTitle, line.description])]
        .map(norm)
        .join(' ');
      return haystack.includes(term) || (termDigits.length >= 6 && digits(row.billTo.phone).includes(termDigits));
    })
    .sort(newestFirst);

  const month = today().slice(0, 7);
  const unpaid = all.filter((row) => row.status === 'unpaid');
  const paidThisMonth = all.filter((row) => row.status === 'paid' && (row.paidAt ?? '').startsWith(month));
  const sum = (rows: BillingInvoice[]) => priceBillingLines(rows.map((row) => ({ unitPrice: row.total, quantity: 1 }))).subtotal;
  return {
    items,
    summary: { unpaidCount: unpaid.length, unpaidTotal: sum(unpaid), paidThisMonth: sum(paidThisMonth), count: all.length },
  };
}

/**
 * THE SOFT-COPY LINK printed as a QR on every invoice.
 *
 * Scanning it opens the invoice PDF on artinu.in without signing in, so the
 * link carries a code only the API can make: an HMAC of the invoice id with
 * the server secret. Nobody can reach another invoice by changing the id.
 * The PDF is drawn fresh each time, so a paid or cancelled invoice shows as
 * such. Changing JWT_SECRET retires every link already printed.
 */
export function invoiceLinkCode(id: string): string {
  return createHmac('sha256', env.JWT_SECRET).update(`artinu-invoice-soft-copy:${id}`).digest('base64url').slice(0, 24);
}

export function isInvoiceLinkCode(id: string, code: string): boolean {
  const expected = Buffer.from(invoiceLinkCode(id));
  const given = Buffer.from(code);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The address in the QR: the company site from the billing settings (artinu.in). */
export function invoiceSoftCopyUrl(invoiceId: string, website: string | null | undefined): string {
  const site = (website ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || 'artinu.in';
  return `https://${site}/invoice/${invoiceId}/${invoiceLinkCode(invoiceId)}`;
}

export async function getBillingInvoice(id: string): Promise<BillingInvoice> {
  const row = await db.billingInvoices.byId(id);
  if (!row) throw notFound('That invoice');
  return clean(row);
}

/**
 * Whether this would be the client's first invoice - which is when the terms
 * and conditions go in the pack. A Console client is matched by its record;
 * someone typed in by hand, by phone number, or by name when there is no phone.
 */
export async function isFirstInvoice(billTo: Pick<BillTo, 'name' | 'phone'>, clientId: string | null | undefined, excludeId?: string): Promise<boolean> {
  const rows = (await db.billingInvoices.find()).filter((row) => row.status !== 'cancelled' && row.id !== excludeId);
  const phone = digits(billTo.phone);
  return !rows.some((row) => {
    if (clientId && row.clientId === clientId) return true;
    if (phone.length >= 10 && digits(row.billTo.phone) === phone) return true;
    return !phone && norm(row.billTo.name) === norm(billTo.name);
  });
}

/** What the next invoice would be numbered, and whether the terms go in - for the dialog. */
export async function nextBillingInfo(input: { invoiceDate?: string; clientId?: string | null; name?: string; phone?: string | null }) {
  const settings = await getBillingSettings();
  const sequence = Math.max(settings.nextSequence, (await highestSequence(settings.branchCode)) + 1);
  const date = input.invoiceDate || today();
  return {
    number: billingNumber(settings.prefix, settings.branchCode, date, sequence),
    sequence,
    dueDays: settings.dueDays,
    firstInvoice: input.name || input.clientId ? await isFirstInvoice({ name: input.name ?? '', phone: input.phone ?? null }, input.clientId ?? null) : true,
    hasUpi: Boolean(settings.upiId),
  };
}

// ── Writing ─────────────────────────────────────────────────────────────────

/** The lines as stored: photographs looked up and copied, amounts worked out here. */
async function buildLines(input: BillingInvoiceInput): Promise<{ lines: BillingLine[]; subtotal: number; discount: number; total: number }> {
  const ids = [...new Set(input.lines.filter((line) => line.kind === 'photo').map((line) => line.artworkId!).filter(Boolean))];
  const artworks = ids.length ? await db.artworks.find({ where: { id: ids } }) : [];
  const byId = new Map(artworks.map((artwork) => [artwork.id, artwork]));
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length) throw badRequest('One of the photographs is no longer in the catalogue. Remove it and choose again.');

  const artistIds = [...new Set(artworks.map((artwork) => artwork.artistId))];
  const profiles = artistIds.length ? await db.profiles.find({ where: { userId: artistIds } }) : [];
  const names = new Map(profiles.map((profile) => [profile.userId, (profile.displayName || profile.fullName || '').trim()]));

  const priced = priceBillingLines(input.lines, input.discount);
  const lines: BillingLine[] = input.lines.map((line, index) => {
    const artwork = line.kind === 'photo' && line.artworkId ? byId.get(line.artworkId)! : null;
    return {
      id: randomUUID(),
      kind: line.kind,
      artworkId: artwork?.id ?? null,
      photoCode: artwork?.photoId ?? null,
      photoTitle: artwork?.title ?? null,
      photographer: artwork ? names.get(artwork.artistId) || null : null,
      description: line.description.trim(),
      frameSize: line.frameSize ?? null,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      amount: priced.amounts[index]!,
    };
  });
  return { lines, subtotal: priced.subtotal, discount: priced.discount, total: priced.total };
}

/** The order a bill is for: it must exist. Null or left out means the bill stands on its own. */
async function checkOrder(orderId: string | null | undefined): Promise<string | null> {
  if (!orderId) return null;
  const order = await db.orders.byId(orderId);
  if (!order) throw badRequest('That order no longer exists.');
  return order.id;
}

/** Orders a bill can be raised for: the most recent ones that are not cancelled. */
export async function billingOrderOptions() {
  const [orders, spaces, clients] = await Promise.all([
    db.orders.find({ orderBy: { field: 'placedAt', direction: 'desc' } }),
    db.spaces.find(),
    db.clients.find().catch(() => []),
  ]);
  const spaceById = new Map(spaces.map((row) => [row.id, row]));
  const clientById = new Map(clients.map((row) => [row.id, row]));
  return orders
    .filter((order) => order.status !== 'cancelled')
    .slice(0, 100)
    .map((order) => ({
      id: order.id,
      reference: order.reference,
      customer: (order.clientId && clientById.get(order.clientId)?.name) || spaceById.get(order.spaceId)?.name || 'Customer',
      clientId: order.clientId ?? null,
      spaceId: order.spaceId,
      total: Number(order.pricing?.total ?? 0),
      placedAt: order.placedAt,
    }));
}

async function checkClient(clientId: string | null | undefined) {
  if (!clientId) return null;
  const client = await db.clients.byId(clientId);
  if (!client) throw notFound('That client');
  return client.id;
}

export async function createBillingInvoice(actor: Actor, input: BillingInvoiceInput): Promise<BillingInvoice> {
  const settings = await getBillingSettings();
  const clientId = await checkClient(input.clientId);
  const priced = await buildLines(input);
  const includeTerms = input.includeTerms ?? (await isFirstInvoice(input.billTo, clientId));
  const now = new Date().toISOString();

  let sequence = Math.max(settings.nextSequence, (await highestSequence(settings.branchCode)) + 1);
  let invoice: BillingInvoice | null = null;
  // Two people saving at the same moment: the unique index refuses the second,
  // and it takes the next number rather than failing.
  for (let attempt = 0; attempt < 25 && !invoice; attempt += 1) {
    try {
      invoice = clean(
        await db.billingInvoices.insert({
          number: billingNumber(settings.prefix, settings.branchCode, input.invoiceDate, sequence),
          sequence,
          branchCode: settings.branchCode,
          clientId,
          orderId: await checkOrder(input.orderId),
          billTo: input.billTo as BillTo,
          plan: input.plan ?? null,
          invoiceDate: input.invoiceDate,
          dueDate: input.dueDate ?? addDays(input.invoiceDate, settings.dueDays),
          installedOn: input.installedOn ?? null,
          ...priced,
          status: 'unpaid',
          paidAt: null,
          paymentMethod: null,
          paymentNote: null,
          cancelledAt: null,
          cancelReason: null,
          includeLetter: input.includeLetter,
          includeTerms,
          notes: input.notes ?? null,
          createdBy: actor.id,
          createdByEmail: actor.email,
          updatedBy: actor.id,
          createdAt: now,
          updatedAt: now,
        } as Omit<BillingInvoice, 'id'> as BillingInvoice),
      );
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      sequence += 1;
    }
  }
  if (!invoice) throw conflict('Could not give this invoice a number. Try again.');

  // The next invoice starts after this one.
  const stored = await db.billingSettings.byId(SETTINGS_ID);
  if (stored) await db.billingSettings.update(SETTINGS_ID, { nextSequence: sequence + 1 });
  else await db.billingSettings.insert({ id: SETTINGS_ID, ...DEFAULT_BILLING_SETTINGS, nextSequence: sequence + 1, updatedBy: null, updatedAt: null });

  await recordAudit({
    actor,
    action: 'billing.invoice_created',
    entity: 'billing_invoice',
    entityId: invoice.id,
    meta: { number: invoice.number, billTo: invoice.billTo.name, total: invoice.total, lines: invoice.lines.length, includeTerms },
  });
  return invoice;
}

export async function updateBillingInvoice(actor: Actor, id: string, input: BillingInvoiceInput): Promise<BillingInvoice> {
  const current = await getBillingInvoice(id);
  if (current.status !== 'unpaid') {
    throw conflict(current.status === 'paid' ? 'A paid invoice cannot be changed. Mark it unpaid first.' : 'A cancelled invoice cannot be changed.');
  }
  const clientId = await checkClient(input.clientId);
  const priced = await buildLines(input);
  // The running number stays; the month and year in the number follow the date.
  const number = billingNumber(current.number.slice(0, current.number.length - String(current.sequence).length - 4 - current.branchCode.length), current.branchCode, input.invoiceDate, current.sequence);
  const settings = await getBillingSettings();
  const updated = clean(
    await db.billingInvoices.update(id, {
      number,
      clientId,
      orderId: input.orderId === undefined ? (current.orderId ?? null) : await checkOrder(input.orderId),
      billTo: input.billTo as BillTo,
      plan: input.plan ?? null,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate ?? addDays(input.invoiceDate, settings.dueDays),
      installedOn: input.installedOn ?? null,
      ...priced,
      includeLetter: input.includeLetter,
      includeTerms: input.includeTerms ?? current.includeTerms,
      notes: input.notes ?? null,
      updatedBy: actor.id,
      updatedAt: new Date().toISOString(),
    }),
  );
  await recordAudit({
    actor,
    action: 'billing.invoice_updated',
    entity: 'billing_invoice',
    entityId: id,
    meta: {
      number: updated.number,
      ...(number !== current.number ? { previousNumber: current.number } : {}),
      totalBefore: current.total,
      totalAfter: updated.total,
    },
  });
  return updated;
}

export async function setBillingStatus(actor: Actor, id: string, input: BillingStatusInput): Promise<BillingInvoice> {
  const current = await getBillingInvoice(id);
  if (current.status === 'cancelled') throw conflict('This invoice is cancelled. Prepare a new one instead.');
  if (input.status === current.status) return current;

  const now = new Date().toISOString();
  const patch: Partial<BillingInvoice> =
    input.status === 'paid'
      ? { status: 'paid', paidAt: input.paidAt ?? today(), paymentMethod: input.paymentMethod ?? null, paymentNote: input.paymentNote ?? null }
      : input.status === 'unpaid'
        ? { status: 'unpaid', paidAt: null, paymentMethod: null, paymentNote: null }
        : { status: 'cancelled', cancelledAt: now, cancelReason: input.reason };
  const updated = clean(await db.billingInvoices.update(id, { ...patch, updatedBy: actor.id, updatedAt: now }));

  await recordAudit({
    actor,
    action: `billing.invoice_${input.status === 'paid' ? 'paid' : input.status === 'unpaid' ? 'marked_unpaid' : 'cancelled'}`,
    entity: 'billing_invoice',
    entityId: id,
    meta: {
      number: updated.number,
      from: current.status,
      to: updated.status,
      ...(input.status === 'paid' ? { paidAt: updated.paidAt, method: updated.paymentMethod } : {}),
      ...(input.status === 'cancelled' ? { reason: input.reason } : {}),
    },
  });
  return updated;
}
