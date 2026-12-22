import {
  BILLING_FRAME_SIZES,
  BILLING_PAYMENT_METHOD_LABELS,
  BILLING_PAYMENT_METHODS,
  BILLING_PLAN_SUGGESTIONS,
  BILLING_STATUS_LABELS,
  billingInvoiceCreateSchema,
  billingNumber,
  billingSettingsSchema,
  formatAmount,
  priceBillingLines,
  type ArtworkWithArtist,
  type BillingInvoice,
  type BillingInvoiceInput,
  type BillingPaymentMethod,
  type BillingSettings,
  type BillingStatus,
  type ClientSearchResult,
} from '@artinu/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, Download, FileText, Loader2, Pencil, Plus, ReceiptText, Search, Settings2, Trash2, Undo2, UserRound, X } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckboxRow } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { SimpleSelect } from '@/components/ui/select';
import { GalleryPicker } from '@/features/console/pages/ConsoleInstallationsPage';
import { useDebounced } from '@/hooks/useDebounced';
import { errorMessage } from '@/lib/api';
import { usePermissions } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { billingService } from '@/services/billing.service';
import { consoleOrdersService } from '@/services/console-orders.service';

/**
 * Console > Billing: prepare an invoice, download the PDF pack (terms on a
 * client's first invoice, the thank-you letter, the invoice), and mark it paid
 * when the money arrives. CEO, manager and accounts.
 */

const STATUS_TONE: Record<BillingStatus, 'warning' | 'success' | 'neutral'> = { unpaid: 'warning', paid: 'success', cancelled: 'neutral' };
const today = () => new Date().toISOString().slice(0, 10);
const dmy = (date: string | null | undefined) => (date ? date.split('-').reverse().join('.') : '-');

// ── The form ────────────────────────────────────────────────────────────────

interface LineDraft {
  key: string;
  kind: 'photo' | 'charge';
  artworkId: string | null;
  photoCode: string | null;
  photoTitle: string | null;
  photographer: string | null;
  description: string;
  frameSize: string;
  unitPrice: string;
  quantity: string;
}

interface FormState {
  clientId: string | null;
  /** The Console order this bill is for; Finance then counts the bill in its place. */
  orderId: string | null;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pin: string;
  plan: string;
  invoiceDate: string;
  dueDate: string;
  installedOn: string;
  discount: string;
  includeLetter: boolean;
  includeTerms: boolean | null;
  notes: string;
  lines: LineDraft[];
}

const key = () => Math.random().toString(36).slice(2);
const NO_ORDER = 'none';

const emptyForm = (): FormState => ({
  clientId: null,
  orderId: null,
  name: '',
  contactName: '',
  phone: '',
  email: '',
  addressLine1: '',
  addressLine2: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  pin: '',
  plan: '',
  invoiceDate: today(),
  dueDate: '',
  installedOn: '',
  discount: '',
  includeLetter: true,
  includeTerms: null,
  notes: '',
  lines: [],
});

function formFrom(invoice: BillingInvoice): FormState {
  const to = invoice.billTo;
  return {
    clientId: invoice.clientId,
    orderId: invoice.orderId ?? null,
    name: to.name,
    contactName: to.contactName ?? '',
    phone: to.phone ?? '',
    email: to.email ?? '',
    addressLine1: to.addressLine1 ?? '',
    addressLine2: to.addressLine2 ?? '',
    city: to.city ?? '',
    state: to.state ?? '',
    pin: to.pin ?? '',
    plan: invoice.plan ?? '',
    invoiceDate: invoice.invoiceDate,
    dueDate: invoice.dueDate ?? '',
    installedOn: invoice.installedOn ?? '',
    discount: invoice.discount ? String(invoice.discount) : '',
    includeLetter: invoice.includeLetter,
    includeTerms: invoice.includeTerms,
    notes: invoice.notes ?? '',
    lines: invoice.lines.map((line) => ({
      key: key(),
      kind: line.kind,
      artworkId: line.artworkId,
      photoCode: line.photoCode,
      photoTitle: line.photoTitle,
      photographer: line.photographer,
      description: line.description,
      frameSize: line.frameSize ?? '',
      unitPrice: String(line.unitPrice),
      quantity: String(line.quantity),
    })),
  };
}

function inputFrom(form: FormState, includeTerms: boolean): BillingInvoiceInput {
  const blank = (value: string) => value.trim() || null;
  return {
    clientId: form.clientId,
    orderId: form.orderId,
    billTo: {
      name: form.name.trim(),
      contactName: blank(form.contactName),
      phone: blank(form.phone),
      email: blank(form.email),
      addressLine1: blank(form.addressLine1),
      addressLine2: blank(form.addressLine2),
      city: blank(form.city),
      state: blank(form.state),
      pin: blank(form.pin),
    },
    plan: blank(form.plan),
    invoiceDate: form.invoiceDate,
    dueDate: form.dueDate || null,
    installedOn: form.installedOn || null,
    lines: form.lines.map((line) => ({
      kind: line.kind,
      artworkId: line.artworkId,
      description: line.description.trim(),
      frameSize: blank(line.frameSize),
      unitPrice: Number(line.unitPrice || 0),
      quantity: Number(line.quantity || 0),
    })),
    discount: Number(form.discount || 0),
    includeLetter: form.includeLetter,
    includeTerms,
    notes: blank(form.notes),
  };
}

/** Pick a Console client or space; the bill-to fields fill in, and stay editable. */
function ClientSearch({ onPick }: { onPick: (result: ClientSearchResult) => void }) {
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const term = useDebounced(q.trim(), 250);
  const results = useQuery({
    queryKey: ['console', 'billing', 'clients', term],
    queryFn: () => consoleOrdersService.searchClients(term),
    enabled: open && term.length >= 2,
  });
  return (
    <div className="relative">
      <Input
        value={q}
        onChange={(event) => {
          setQ(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Find a client or space by name, phone or email"
        icon={<Search />}
        aria-label="Find a client"
      />
      {open && term.length >= 2 && (
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg">
          {results.isLoading ? (
            <p className="px-3 py-2 text-sm text-muted">Searching…</p>
          ) : (results.data ?? []).length === 0 ? (
            <p className="px-3 py-2 text-sm text-muted">No client by that name - type the details below.</p>
          ) : (
            (results.data ?? []).map((result) => (
              <button
                key={`${result.kind}-${result.clientId ?? result.spaceId}`}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onPick(result);
                  setQ('');
                  setOpen(false);
                }}
                className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-sand"
              >
                <UserRound className="mt-0.5 size-4 shrink-0 text-muted" />
                <span className="min-w-0">
                  <span className="block truncate text-ink">{result.name}</span>
                  <span className="block truncate text-xs text-muted">{[result.contactName, result.phone, result.city].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function InvoiceDialog({ open, editing, onClose }: { open: boolean; editing: BillingInvoice | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = React.useState<FormState>(emptyForm);
  const [picking, setPicking] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const set = <K extends keyof FormState>(field: K, value: FormState[K]) => setForm((current) => ({ ...current, [field]: value }));

  React.useEffect(() => {
    if (!open) return;
    setForm(editing ? formFrom(editing) : emptyForm());
    setPicking(false);
    setErrors({});
  }, [open, editing]);

  const name = useDebounced(form.name.trim(), 400);
  const phone = useDebounced(form.phone.trim(), 400);
  const orderOptions = useQuery({ queryKey: ['console', 'billing', 'order-options'], queryFn: () => billingService.orderOptions(), staleTime: 60_000 });
  const next = useQuery({
    queryKey: ['console', 'billing', 'next', form.invoiceDate, form.clientId, name, phone],
    queryFn: () => billingService.next({ date: form.invoiceDate, clientId: form.clientId, name, phone }),
    enabled: open && !editing,
    placeholderData: keepPreviousData,
  });
  // Terms go in on a first invoice unless someone decides otherwise.
  const includeTerms = form.includeTerms ?? next.data?.firstInvoice ?? true;

  const priced = priceBillingLines(
    form.lines.map((line) => ({ unitPrice: Number(line.unitPrice || 0), quantity: Number(line.quantity || 0) })),
    Number(form.discount || 0),
  );

  const pickClient = async (result: ClientSearchResult) => {
    // The bill is for this customer's order when they have exactly one open order.
    const theirs = (orderOptions.data ?? []).filter(
      (order) => (result.clientId && order.clientId === result.clientId) || (result.spaceId && order.spaceId === result.spaceId),
    );
    setForm((current) => ({
      ...current,
      orderId: current.orderId ?? (theirs.length === 1 ? theirs[0]!.id : null),
      clientId: result.clientId,
      name: result.name,
      contactName: result.contactName ?? '',
      phone: result.phone ?? '',
      email: result.email ?? '',
      city: result.city ?? current.city,
      includeTerms: null,
    }));
    if (result.clientId) {
      try {
        const { client } = await consoleOrdersService.client(result.clientId);
        setForm((current) => ({
          ...current,
          addressLine1: client.addressLine1 ?? '',
          addressLine2: client.addressLine2 ?? '',
          city: client.city ?? current.city,
          state: client.state ?? current.state,
          pin: client.pin ?? '',
        }));
      } catch {
        // The search result already filled what matters; the address can be typed.
      }
    }
  };

  const togglePhoto = (artwork: ArtworkWithArtist) =>
    setForm((current) => {
      if (current.lines.some((line) => line.artworkId === artwork.id)) {
        return { ...current, lines: current.lines.filter((line) => line.artworkId !== artwork.id) };
      }
      const last = [...current.lines].reverse().find((line) => line.kind === 'photo');
      return {
        ...current,
        lines: [
          ...current.lines,
          {
            key: key(),
            kind: 'photo',
            artworkId: artwork.id,
            photoCode: artwork.photoId ?? null,
            photoTitle: artwork.title,
            photographer: artwork.artist.name,
            description: last?.description || 'Framed photograph',
            frameSize: last?.frameSize || 'A3',
            unitPrice: last?.unitPrice || '',
            quantity: '1',
          },
        ],
      };
    });

  const addCharge = () =>
    setForm((current) => ({
      ...current,
      lines: [
        ...current.lines,
        { key: key(), kind: 'charge', artworkId: null, photoCode: null, photoTitle: null, photographer: null, description: current.plan || '', frameSize: '', unitPrice: '', quantity: '1' },
      ],
    }));

  const setLine = (lineKey: string, patch: Partial<LineDraft>) =>
    setForm((current) => ({ ...current, lines: current.lines.map((line) => (line.key === lineKey ? { ...line, ...patch } : line)) }));

  const save = useMutation({
    mutationFn: async (download: boolean) => {
      const input = inputFrom(form, includeTerms);
      const parsed = billingInvoiceCreateSchema.safeParse(input);
      if (!parsed.success) {
        const found: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const path = issue.path.join('.');
          if (!found[path]) found[path] = issue.message;
        }
        setErrors(found);
        throw new Error(parsed.error.issues[0]?.message ?? 'Check the invoice');
      }
      setErrors({});
      const saved = editing ? await billingService.update(editing.id, parsed.data) : await billingService.create(parsed.data);
      if (download) await billingService.downloadPdf(saved);
      return saved;
    },
    onSuccess: (saved, download) => {
      toast.success(`${saved.number} ${editing ? 'updated' : 'created'}${download ? ' - PDF downloaded' : ''}`);
      void queryClient.invalidateQueries({ queryKey: ['console', 'billing'] });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const selected = form.lines.filter((line) => line.artworkId).map((line) => line.artworkId!);
  const lineError = (index: number, field: string) => errors[`lines.${index}.${field}`];

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[94vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${editing.number}` : 'New invoice'}</DialogTitle>
          <DialogDescription>
            {editing
              ? 'The running number stays the same. Changes are recorded in the audit log.'
              : next.data
                ? `This will be ${next.data.number}.`
                : 'The number is given when you save.'}
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Bill to</h3>
          <ClientSearch onPick={(result) => void pickClient(result)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Client or venue" required error={errors['billTo.name']}>
              <Input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value, includeTerms: null }))} placeholder="Nib & Nosh Cafe, or the person for a home" />
            </Field>
            <Field label="Contact person"><Input value={form.contactName} onChange={(event) => set('contactName', event.target.value)} /></Field>
            <Field label="Phone"><Input value={form.phone} onChange={(event) => set('phone', event.target.value)} inputMode="tel" /></Field>
            <Field label="Email" error={errors['billTo.email']}><Input type="email" value={form.email} onChange={(event) => set('email', event.target.value)} /></Field>
            <Field label="Address"><Input value={form.addressLine1} onChange={(event) => set('addressLine1', event.target.value)} placeholder="Flat, building, street" /></Field>
            <Field label="Area"><Input value={form.addressLine2} onChange={(event) => set('addressLine2', event.target.value)} placeholder="Locality" /></Field>
            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <Field label="City"><Input value={form.city} onChange={(event) => set('city', event.target.value)} /></Field>
              <Field label="State"><Input value={form.state} onChange={(event) => set('state', event.target.value)} /></Field>
              <Field label="PIN"><Input value={form.pin} onChange={(event) => set('pin', event.target.value)} inputMode="numeric" /></Field>
            </div>
          </div>
          {form.clientId && (
            <p className="text-xs text-muted">
              Linked to a Console client.{' '}
              <button type="button" className="underline" onClick={() => set('clientId', null)}>Unlink</button>
            </p>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Plan and dates</h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Subscription plan" className="sm:col-span-4">
              <Input value={form.plan} onChange={(event) => set('plan', event.target.value)} list="billing-plans" placeholder="Single frame A2 home decor" />
              <datalist id="billing-plans">{BILLING_PLAN_SUGGESTIONS.map((plan) => <option key={plan} value={plan} />)}</datalist>
            </Field>
            <Field label="Invoice date" required><Input type="date" value={form.invoiceDate} onChange={(event) => set('invoiceDate', event.target.value)} /></Field>
            <Field label="Due date" hint={form.dueDate ? undefined : next.data?.dueDays ? `${next.data.dueDays} days after` : 'Same day'} error={errors.dueDate}>
              <Input type="date" value={form.dueDate} min={form.invoiceDate} onChange={(event) => set('dueDate', event.target.value)} />
            </Field>
            <Field label="Frame installed on"><Input type="date" value={form.installedOn} onChange={(event) => set('installedOn', event.target.value)} /></Field>
            <Field label="For order" hint="Finance counts this bill in the order's place, so it is never counted twice." className="sm:col-span-4">
              <SimpleSelect
                value={form.orderId ?? NO_ORDER}
                onValueChange={(value) => set('orderId', value === NO_ORDER ? null : value)}
                options={[
                  { value: NO_ORDER, label: 'Not for an order' },
                  ...(orderOptions.data ?? []).map((order) => ({
                    value: order.id,
                    label: `${order.reference} · ${order.customer} · ₹${order.total.toLocaleString('en-IN')}`,
                  })),
                ]}
              />
            </Field>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Frames and charges</h3>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant={picking ? 'secondary' : 'outline'} onClick={() => setPicking((value) => !value)}>
                {picking ? <Check /> : <Plus />} {picking ? 'Done choosing' : 'Add photographs'}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={addCharge}><Plus /> Add a charge</Button>
            </div>
          </div>
          {picking && (
            <div className="rounded-2xl border border-line p-3">
              <p className="mb-2 text-xs text-muted">Tap a photograph to add it; tap again to take it off. Search by title, photographer or photo ID.</p>
              <GalleryPicker selected={selected} onToggle={togglePhoto} />
            </div>
          )}
          {errors.lines && <p className="text-sm text-danger">{errors.lines}</p>}
          {form.lines.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
              Add the photographs on the wall, or a charge such as the monthly plan.
            </p>
          ) : (
            <div className="space-y-2">
              <datalist id="billing-frame-sizes">{BILLING_FRAME_SIZES.map((size) => <option key={size} value={size} />)}</datalist>
              {form.lines.map((line, index) => {
                const amount = priced.amounts[index] ?? 0;
                return (
                  <div key={line.key} className="grid items-start gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[7rem_1fr_5.5rem_6.5rem_4.5rem_6rem_2rem]">
                    <div className="pt-1.5 text-sm">
                      {line.kind === 'photo' ? (
                        <>
                          <span className="font-semibold text-ink">{line.photoCode ?? 'No ID'}</span>
                          <span className="block truncate text-xs text-muted" title={`${line.photoTitle ?? ''} - ${line.photographer ?? ''}`}>{line.photoTitle}</span>
                        </>
                      ) : (
                        <span className="text-muted">Charge</span>
                      )}
                    </div>
                    <Field error={lineError(index, 'description')}>
                      <Input value={line.description} onChange={(event) => setLine(line.key, { description: event.target.value })} placeholder="Framed photograph" aria-label="Description" />
                    </Field>
                    <Input value={line.frameSize} onChange={(event) => setLine(line.key, { frameSize: event.target.value })} list="billing-frame-sizes" placeholder="Frame" aria-label="Frame size" />
                    <Field error={lineError(index, 'unitPrice')}>
                      <Input type="number" min={0} step="0.01" value={line.unitPrice} onChange={(event) => setLine(line.key, { unitPrice: event.target.value })} placeholder="₹ price" aria-label="Price" />
                    </Field>
                    <Field error={lineError(index, 'quantity')}>
                      <Input type="number" min={1} step={1} value={line.quantity} onChange={(event) => setLine(line.key, { quantity: event.target.value })} aria-label="Quantity" />
                    </Field>
                    <p className="pt-2 text-right text-sm tabular-nums text-ink">{formatAmount(amount)}</p>
                    <Button type="button" variant="ghost" size="icon" aria-label="Remove line" onClick={() => setForm((current) => ({ ...current, lines: current.lines.filter((row) => row.key !== line.key) }))}>
                      <Trash2 />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="ml-auto max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="tabular-nums">{formatAmount(priced.subtotal)}</span></div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">Discount</span>
              <Input className="h-8 w-28 text-right" type="number" min={0} step="0.01" value={form.discount} onChange={(event) => set('discount', event.target.value)} placeholder="₹0" aria-label="Discount" />
            </div>
            <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><span>Total</span><span className="tabular-nums">{formatAmount(priced.total)}</span></div>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">In the PDF</h3>
          <CheckboxRow checked={form.includeLetter} onCheckedChange={(value) => set('includeLetter', value)} label="The thank-you letter (Your Space. Their Stage.)" />
          <CheckboxRow
            checked={includeTerms}
            onCheckedChange={(value) => set('includeTerms', value)}
            label={
              <>
                The terms and conditions agreement
                {!editing && next.data && (
                  <span className="ml-1 text-xs text-muted">- {next.data.firstInvoice ? 'first invoice for this client' : 'they have had an invoice before'}</span>
                )}
              </>
            }
          />
          {next.data && !next.data.hasUpi && (
            <p className="text-xs text-warning">No UPI ID is set yet, so the PDF has no payment QR. Add it under Billing settings.</p>
          )}
          <Field label="Internal notes" hint="Never printed.">
            <Textarea rows={2} value={form.notes} onChange={(event) => set('notes', event.target.value)} />
          </Field>
        </section>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate(false)}>Save</Button>
          <Button disabled={save.isPending} onClick={() => save.mutate(true)}>
            {save.isPending ? <Loader2 className="animate-spin" /> : <Download />} Save and download PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Paid / cancelled ────────────────────────────────────────────────────────

function PaidDialog({ invoice, onClose }: { invoice: BillingInvoice | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [paidAt, setPaidAt] = React.useState(today());
  const [method, setMethod] = React.useState<BillingPaymentMethod>('upi');
  const [note, setNote] = React.useState('');
  React.useEffect(() => {
    if (invoice) {
      setPaidAt(today());
      setMethod('upi');
      setNote('');
    }
  }, [invoice]);
  const save = useMutation({
    mutationFn: () => billingService.setStatus(invoice!.id, { status: 'paid', paidAt, paymentMethod: method, paymentNote: note || null }),
    onSuccess: (saved) => {
      toast.success(`${saved.number} marked paid`);
      void queryClient.invalidateQueries({ queryKey: ['console', 'billing'] });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Dialog open={Boolean(invoice)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Mark {invoice?.number} paid</DialogTitle>
          <DialogDescription>{invoice ? `${formatAmount(invoice.total)} from ${invoice.billTo.name}.` : ''}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Received on"><Input type="date" value={paidAt} max={today()} onChange={(event) => setPaidAt(event.target.value)} /></Field>
          <Field label="How">
            <SimpleSelect value={method} onValueChange={(value) => setMethod(value as BillingPaymentMethod)} options={BILLING_PAYMENT_METHODS.map((value) => ({ value, label: BILLING_PAYMENT_METHOD_LABELS[value] }))} />
          </Field>
          <Field label="Reference" hint="UPI reference, cheque number - optional."><Input value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />} Mark paid</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({ invoice, onClose }: { invoice: BillingInvoice | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = React.useState('');
  React.useEffect(() => setReason(''), [invoice]);
  const save = useMutation({
    mutationFn: () => billingService.setStatus(invoice!.id, { status: 'cancelled', reason }),
    onSuccess: (saved) => {
      toast.success(`${saved.number} cancelled`);
      void queryClient.invalidateQueries({ queryKey: ['console', 'billing'] });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Dialog open={Boolean(invoice)} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel {invoice?.number}?</DialogTitle>
          <DialogDescription>The number is kept and never reused, so the series stays complete. A cancelled invoice cannot be reopened.</DialogDescription>
        </DialogHeader>
        <Field label="Why" required><Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Wrong amount - replaced by the next invoice" /></Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Keep it</Button>
          <Button variant="danger" disabled={save.isPending || reason.trim().length < 3} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />} Cancel invoice</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Settings ────────────────────────────────────────────────────────────────

function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['console', 'billing', 'settings'], queryFn: billingService.settings, enabled: open });
  const [form, setForm] = React.useState<Record<string, string>>({});
  React.useEffect(() => {
    if (open && settings.data) {
      const { updatedAt: _a, updatedBy: _b, ...rest } = settings.data;
      setForm(Object.fromEntries(Object.entries(rest).map(([field, value]) => [field, value == null ? '' : String(value)])));
    }
  }, [open, settings.data]);
  const set = (field: string, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const save = useMutation({
    mutationFn: () => {
      const parsed = billingSettingsSchema.safeParse(form);
      if (!parsed.success) throw new Error(`${parsed.error.issues[0]?.path.join('.')}: ${parsed.error.issues[0]?.message}`);
      return billingService.saveSettings(parsed.data);
    },
    onSuccess: () => {
      toast.success('Billing settings saved');
      void queryClient.invalidateQueries({ queryKey: ['console', 'billing'] });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const preview = form.prefix && form.branchCode && form.nextSequence ? billingNumber(form.prefix, form.branchCode, today(), Number(form.nextSequence)) : '';
  const text = (field: string, label: string, hint?: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <Field label={label} hint={hint}>
      <Input value={form[field] ?? ''} onChange={(event) => set(field, event.target.value)} {...extra} />
    </Field>
  );
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Billing settings</DialogTitle>
          <DialogDescription>What every invoice PDF prints about ARTINU, and the number the next invoice takes.</DialogDescription>
        </DialogHeader>
        {settings.isLoading ? (
          <Skeleton className="h-64 rounded-2xl" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {text('prefix', 'Prefix', undefined, { maxLength: 6 })}
            {text('branchCode', 'Branch code', undefined, { maxLength: 6 })}
            {text('nextSequence', 'Next running number', undefined, { inputMode: 'numeric' })}
            <p className="text-xs text-muted sm:col-span-3">Next invoice dated today: <span className="font-semibold text-ink">{preview || '-'}</span> (prefix, branch, month, year, running number).</p>
            {text('upiId', 'UPI ID', 'Printed with a QR that fills in the amount.')}
            {text('payeeName', 'Name on UPI')}
            {text('phone', 'Phone on the invoice')}
            <p className="text-xs text-muted sm:col-span-3">Net banking: printed below the UPI ID once the bank, account number and IFSC are all filled in.</p>
            {text('bankName', 'Bank name')}
            {text('accountHolder', 'Account holder')}
            {text('accountNumber', 'Account number', undefined, { inputMode: 'numeric', autoComplete: 'off' })}
            {text('ifsc', 'IFSC', undefined, { maxLength: 11, style: { textTransform: 'uppercase' } })}
            {text('email', 'Email')}
            {text('website', 'Website')}
            {text('cityLine', 'City line')}
            {text('dueDays', 'Days to pay', '0 = due the same day.', { inputMode: 'numeric' })}
            {text('signatoryName', 'Letter signed by')}
            {text('signatoryTitle', 'Their title')}
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={save.isPending || settings.isLoading} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />} Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── The page ────────────────────────────────────────────────────────────────

export default function ConsoleBillingPage() {
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const [status, setStatus] = React.useState<BillingStatus | ''>('');
  const [q, setQ] = React.useState('');
  const term = useDebounced(q.trim(), 300);
  const [creating, setCreating] = React.useState(false);
  const [editing, setEditing] = React.useState<BillingInvoice | null>(null);
  const [paying, setPaying] = React.useState<BillingInvoice | null>(null);
  const [cancelling, setCancelling] = React.useState<BillingInvoice | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [downloading, setDownloading] = React.useState<string | null>(null);

  const list = useQuery({
    queryKey: ['console', 'billing', 'list', status, term],
    queryFn: () => billingService.list({ status: status || undefined, q: term || undefined }),
    placeholderData: keepPreviousData,
  });

  const unpay = useMutation({
    mutationFn: (invoice: BillingInvoice) => billingService.setStatus(invoice.id, { status: 'unpaid' }),
    onSuccess: (saved) => {
      toast.success(`${saved.number} marked unpaid`);
      void queryClient.invalidateQueries({ queryKey: ['console', 'billing'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const download = async (invoice: BillingInvoice) => {
    setDownloading(invoice.id);
    try {
      await billingService.downloadPdf(invoice);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDownloading(null);
    }
  };

  const summary = list.data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ReceiptText}
        eyebrow="Money"
        title="Billing"
        description="Prepare an invoice and download it as one PDF: the terms on a client's first invoice, the thank-you letter, then the invoice with every photo ID. Mark it paid when the money arrives."
        actions={
          <div className="flex flex-wrap gap-2">
            {can('billing.settings') && (
              <Button variant="outline" onClick={() => setSettingsOpen(true)}><Settings2 /> Billing settings</Button>
            )}
            <Button onClick={() => setCreating(true)}><Plus /> New invoice</Button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Waiting to be paid', value: summary ? formatAmount(summary.unpaidTotal) : '-', hint: summary ? `${summary.unpaidCount} invoice${summary.unpaidCount === 1 ? '' : 's'}` : '' },
          { label: 'Received this month', value: summary ? formatAmount(summary.paidThisMonth) : '-', hint: 'Marked paid' },
          { label: 'Invoices prepared', value: summary ? String(summary.count) : '-', hint: 'All time' },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs text-muted">{stat.label}</p>
            <p className="mt-1 font-display text-2xl text-ink tabular-nums">{stat.value}</p>
            <p className="text-xs text-subtle">{stat.hint}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['', 'unpaid', 'paid', 'cancelled'] as const).map((value) => (
          <button
            key={value || 'all'}
            onClick={() => setStatus(value)}
            className={cn('rounded-full border px-3 py-1.5 text-xs', status === value ? 'border-ink bg-ink text-canvas' : 'border-line text-ink-soft hover:text-ink')}
          >
            {value ? BILLING_STATUS_LABELS[value] : 'All'}
          </button>
        ))}
        <div className="ml-auto w-72">
          <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Number, client, phone or photo ID" icon={<Search />} aria-label="Search invoices" />
        </div>
      </div>

      {list.isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-20 rounded-2xl" />)}</div>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.data?.items.length ? (
        <EmptyState
          icon={<FileText />}
          title={term || status ? 'No invoice matches that' : 'No invoices yet'}
          description={term || status ? 'Try another search, or clear the filter.' : 'Prepare the first one - the PDF comes with the thank-you letter and, the first time, the terms.'}
          action={!term && !status ? <Button onClick={() => setCreating(true)}><Plus /> New invoice</Button> : undefined}
        />
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {list.data.items.map((invoice) => {
            const photos = invoice.lines.filter((line) => line.photoCode).map((line) => line.photoCode!);
            return (
              <div key={invoice.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 p-4', invoice.status === 'cancelled' && 'opacity-60')}>
                <div className="min-w-[11rem]">
                  <p className="font-semibold tabular-nums text-ink">{invoice.number}</p>
                  <p className="text-xs text-muted">{dmy(invoice.invoiceDate)}{invoice.status === 'unpaid' && invoice.dueDate ? ` · due ${dmy(invoice.dueDate)}` : ''}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{invoice.billTo.name}</p>
                  <p className="truncate text-xs text-muted">
                    {[invoice.plan, photos.length ? `${photos.slice(0, 4).join(', ')}${photos.length > 4 ? ` +${photos.length - 4}` : ''}` : null].filter(Boolean).join(' · ') || `${invoice.lines.length} line${invoice.lines.length === 1 ? '' : 's'}`}
                  </p>
                </div>
                <p className="w-24 text-right font-semibold tabular-nums text-ink">{formatAmount(invoice.total)}</p>
                <div className="w-28">
                  <Badge variant={STATUS_TONE[invoice.status]}>{BILLING_STATUS_LABELS[invoice.status]}</Badge>
                  {invoice.status === 'paid' && invoice.paidAt && <p className="mt-0.5 text-[0.6875rem] text-muted">{dmy(invoice.paidAt)}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button size="sm" variant="outline" disabled={downloading === invoice.id} onClick={() => void download(invoice)}>
                    {downloading === invoice.id ? <Loader2 className="animate-spin" /> : <Download />} PDF
                  </Button>
                  {invoice.status === 'unpaid' && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setPaying(invoice)}><Check /> Paid</Button>
                      <Button size="icon" variant="ghost" aria-label={`Edit ${invoice.number}`} onClick={() => setEditing(invoice)}><Pencil /></Button>
                    </>
                  )}
                  {invoice.status === 'paid' && (
                    <Button size="sm" variant="ghost" disabled={unpay.isPending} onClick={() => unpay.mutate(invoice)}><Undo2 /> Unpaid</Button>
                  )}
                  {invoice.status !== 'cancelled' && (
                    <Button size="icon" variant="ghost" aria-label={`Cancel ${invoice.number}`} onClick={() => setCancelling(invoice)}><Ban /></Button>
                  )}
                  {invoice.status === 'cancelled' && invoice.cancelReason && (
                    <span className="flex items-center gap-1 text-xs text-muted" title={invoice.cancelReason}><X className="size-3.5" /> {invoice.cancelReason}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <InvoiceDialog open={creating || Boolean(editing)} editing={editing} onClose={() => { setCreating(false); setEditing(null); }} />
      <PaidDialog invoice={paying} onClose={() => setPaying(null)} />
      <CancelDialog invoice={cancelling} onClose={() => setCancelling(null)} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
