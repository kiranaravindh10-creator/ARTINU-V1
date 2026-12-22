import type {
  BillingInvoice,
  BillingInvoiceInput,
  BillingListQuery,
  BillingSettings,
  BillingSettingsInput,
  BillingStatusInput,
} from '@artinu/shared';
import { api } from '@/lib/api';

export interface BillingList {
  items: BillingInvoice[];
  summary: { unpaidCount: number; unpaidTotal: number; paidThisMonth: number; count: number };
}

export interface BillingNext {
  number: string;
  sequence: number;
  dueDays: number;
  firstInvoice: boolean;
  hasUpi: boolean;
}

export interface BillingOrderOption {
  id: string;
  reference: string;
  customer: string;
  clientId: string | null;
  spaceId: string;
  total: number;
  placedAt: string;
}

/** Console > Billing - invoices prepared by hand, and their PDF pack. */
export const billingService = {
  async list(query: Partial<BillingListQuery>) {
    const params = Object.fromEntries(Object.entries(query).filter(([, value]) => value));
    const { data } = await api.get<BillingList>('/admin/billing', { params });
    return data;
  },

  /** Orders a bill can be raised for, newest first. */
  async orderOptions() {
    const { data } = await api.get<{ orders: BillingOrderOption[] }>('/admin/billing/order-options');
    return data.orders;
  },

  async next(params: { date?: string; clientId?: string | null; name?: string; phone?: string | null }) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value));
    const { data } = await api.get<BillingNext>('/admin/billing/next', { params: clean });
    return data;
  },

  async create(input: BillingInvoiceInput) {
    const { data } = await api.post<BillingInvoice>('/admin/billing', input);
    return data;
  },

  async update(id: string, input: BillingInvoiceInput) {
    const { data } = await api.put<BillingInvoice>(`/admin/billing/${id}`, input);
    return data;
  },

  async setStatus(id: string, input: BillingStatusInput) {
    const { data } = await api.post<BillingInvoice>(`/admin/billing/${id}/status`, input);
    return data;
  },

  async settings() {
    const { data } = await api.get<BillingSettings>('/admin/billing/settings');
    return data;
  },

  async saveSettings(input: BillingSettingsInput) {
    const { data } = await api.put<BillingSettings>('/admin/billing/settings', input);
    return data;
  },

  /** The PDF pack - terms (first time), letter, invoice - straight to the downloads folder. */
  async downloadPdf(invoice: Pick<BillingInvoice, 'id' | 'number'>) {
    const response = await api.get<Blob>(`/admin/billing/${invoice.id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${invoice.number}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
