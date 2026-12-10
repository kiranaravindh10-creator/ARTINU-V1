/**
 * Query keys in one place so invalidation after a mutation cannot miss a
 * cache entry that lives in another feature folder.
 */
export const qk = {
  session: ['session'] as const,

  gallery: (params: Record<string, unknown>) => ['gallery', params] as const,
  galleryInfinite: (params: Record<string, unknown>) => ['gallery', 'infinite', params] as const,
  artwork: (id: string) => ['artwork', id] as const,
  artworkRelated: (id: string) => ['artwork', id, 'related'] as const,

  artists: (params?: Record<string, unknown>) => ['artists', params ?? {}] as const,
  artist: (slug: string) => ['artist', slug] as const,

  spaces: ['spaces'] as const,
  space: (id: string) => ['space', id] as const,

  cart: ['cart'] as const,
  wishlist: ['wishlist'] as const,

  orders: (params?: Record<string, unknown>) => ['orders', params ?? {}] as const,
  order: (id: string) => ['order', id] as const,

  payment: (id: string) => ['payment', id] as const,

  invoices: ['invoices'] as const,
  rotation: ['rotation'] as const,
  installations: ['installations'] as const,

  notifications: ['notifications'] as const,
  supportTickets: ['support-tickets'] as const,

  myArtworks: (params?: Record<string, unknown>) => ['my-artworks', params ?? {}] as const,
  // Under 'my-artworks' so every invalidation of the artist's own work refreshes it too.
  recentlyDeleted: ['my-artworks', 'recently-deleted'] as const,
  payouts: ['payouts'] as const,

  analytics: (scope: string) => ['analytics', scope] as const,

  admin: {
    orders: (params?: Record<string, unknown>) => ['admin', 'orders', params ?? {}] as const,
    moderation: (params?: Record<string, unknown>) => ['admin', 'moderation', params ?? {}] as const,
    users: (params?: Record<string, unknown>) => ['admin', 'users', params ?? {}] as const,
    spaces: (params?: Record<string, unknown>) => ['admin', 'spaces', params ?? {}] as const,
    artists: (params?: Record<string, unknown>) => ['admin', 'artists', params ?? {}] as const,
    applications: (params?: Record<string, unknown>) =>
      ['admin', 'applications', params ?? {}] as const,
    consultations: (params?: Record<string, unknown>) =>
      ['admin', 'consultations', params ?? {}] as const,
    payments: (params?: Record<string, unknown>) => ['admin', 'payments', params ?? {}] as const,
    audit: (params?: Record<string, unknown>) => ['admin', 'audit', params ?? {}] as const,
    system: ['admin', 'system'] as const,
    people: (params?: Record<string, unknown>) => ['admin', 'people', params ?? {}] as const,
    person: (id: string) => ['admin', 'people', 'detail', id] as const,
    expenses: (params?: Record<string, unknown>) => ['admin', 'expenses', params ?? {}] as const,
    expense: (id: string) => ['admin', 'expenses', 'detail', id] as const,
    expenseApprovals: ['admin', 'expenses', 'approvals'] as const,
    eligibleApprovers: (id: string) => ['admin', 'expenses', 'eligible-approvers', id] as const,
    approverOptions: ['admin', 'finance', 'approvers'] as const,
    expenseCategories: (all: boolean) => ['admin', 'expense-categories', all] as const,
    financeDashboard: ['admin', 'finance', 'dashboard'] as const,
    transactions: (params?: Record<string, unknown>) => ['admin', 'finance', 'transactions', params ?? {}] as const,
    invoices: (params?: Record<string, unknown>) => ['admin', 'finance', 'invoices', params ?? {}] as const,
    financeSettings: ['admin', 'finance', 'settings'] as const,
    orderFinance: (id: string) => ['admin', 'orders', 'finance', id] as const,
    priceApprovals: ['admin', 'orders', 'price-approvals'] as const,
    clients: (q: string) => ['admin', 'clients', q] as const,
  },
} as const;
