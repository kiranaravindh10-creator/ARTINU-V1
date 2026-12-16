import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type {
  Client,
  Expense,
  ExpenseCategory,
  ExpensePayment,
  SupportSession,
  Coupon,
  Warning,
  RemovalRequest,
  ArtistApplication,
  Artwork,
  AuditLogEntry,
  Cafe,
  CollaborationSlide,
  ConsultationRequest,
  FeaturedCollection,
  HeroSlide,
  Installation,
  Invoice,
  Notification,
  Order,
  Payment,
  Payout,
  Profile,
  RotationCycle,
  Space,
  SupportTicket,
  User,
  WishlistEntry,
  InstallationState,
  PrintSize,
  FrameOrientation,
  LocationCategory,
  LocationStatus,
  ThemeStatus,
  BillingInvoice,
  BillingSettings,
} from '@artinu/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/config/env';
import { logger } from '@/utils/logger';
import { HttpError } from '@/utils/errors';
import { CachedTable } from '@/database/read-cache';
import { MemoryTable, SupabaseTable, type Table, type UniqueRule } from '@/database/table';

/** A user row as stored — the API never returns `passwordHash`. */
export interface StoredUser extends User {
  passwordHash: string;
  phone?: string | null;
}

/**
 * A short-lived numeric code. Two flows use it, told apart by `purpose`:
 * the sign-in challenge, and email verification at registration.
 */
export interface OtpChallengeRecord {
  id: string;
  userId: string;
  /**
   * The code in the clear. Sign-in still writes this. Verification does not —
   * it writes `codeHash` and leaves this empty, so a live verification code
   * cannot be read out of the database.
   */
  code: string;
  /** sha256 of the code. Preferred over `code` when present. */
  codeHash?: string | null;
  /** 'sign_in' (the default, and everything written before migration 010) or 'email_verification'. */
  purpose?: string;
  sentTo: string;
  channel: 'email' | 'phone';
  expiresAt: string;
  attempts: number;
  consumed: boolean;
  createdAt: string;
}

/** One-time tokens for password reset and email verification. */
export interface TokenRecord {
  id: string;
  userId: string;
  token: string;
  /** 'email_change' carries the new address in `meta.newEmail` until it is confirmed. */
  purpose: 'password_reset' | 'email_verification' | 'email_change';
  meta?: Record<string, unknown> | null;
  expiresAt: string;
  consumed: boolean;
  createdAt: string;
}

export interface FollowRecord {
  id: string;
  userId: string;
  artistId: string;
  createdAt: string;
}

/** A photograph in the sign-in page's carousel (021_signin_page.sql). */
export interface SigninSlideRecord {
  id: string;
  artworkId: string;
  position: number;
  isActive: boolean;
  titleOverride: string | null;
  caption: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** The single row of sign-in page settings; its id is always 'default'. */
export interface SigninSettingsRecord {
  id: string;
  backgroundArtworkId: string | null;
  overlay: number;
  blur: number;
  intervalSeconds: number;
  autoplay: boolean;
  pauseOnHover: boolean;
  transition: 'fade' | 'slide';
  updatedBy: string | null;
  updatedAt: string;
}

import type { UiContentRecord } from '@artinu/shared';

export interface Database {
  users: Table<StoredUser>;
  profiles: Table<Profile>;  spaces: Table<Space>;
  artworks: Table<Artwork>;
  orders: Table<Order>;
  payments: Table<Payment>;
  invoices: Table<Invoice>;
  coupons: Table<Coupon>;
  installations: Table<Installation>;
  rotations: Table<RotationCycle>;
  notifications: Table<Notification>;
  payouts: Table<Payout>;
  supportTickets: Table<SupportTicket>;
  consultations: Table<ConsultationRequest>;
  applications: Table<ArtistApplication>;
  auditLogs: Table<AuditLogEntry>;
  wishlists: Table<WishlistEntry>;
  follows: Table<FollowRecord>;
  otpChallenges: Table<OtpChallengeRecord>;
  tokens: Table<TokenRecord>;
  uiContent: Table<UiContentRecord>;
  warnings: Table<Warning>;
  removalRequests: Table<RemovalRequest>;
  heroSlides: Table<HeroSlide>;
  featuredCollections: Table<FeaturedCollection>;
  cafes: Table<Cafe>;
  collaborationSlides: Table<CollaborationSlide>;
  errorLogs: Table<{ id: string } & Record<string, any>>;
  employees: Table<{ id: string } & Record<string, any>>;
  frames: Table<{ id: string } & Record<string, any>>;
  frameMovements: Table<{ id: string } & Record<string, any>>;
  /**
   * Every email the app has tried to send.
   *
   * In the database rather than on disk because the disk does not survive: the
   * mailbox used to live in server/.data/mail, and Render replaces the
   * filesystem on every deploy and every restart. So the one screen that could
   * answer "did the password reset actually go out?" was permanently empty in
   * production, which is precisely where the question gets asked.
   */
  mailLog: Table<{ id: string } & Record<string, any>>;
  /** Businesses ARTINU works with, with or without a login. See console-orders.ts. */
  clients: Table<Client>;
  supportSessions: Table<SupportSession>;
  expenseCategories: Table<ExpenseCategory>;
  expenses: Table<Expense>;
  expensePayments: Table<ExpensePayment>;
  // ── Community and ARTINU in Spaces (migration 020) ───────────────────────
  artworkAppreciations: Table<AppreciationRecord>;
  artworkComments: Table<CommentRecord>;
  locations: Table<LocationRecord>;
  locationInstallations: Table<LocationInstallationRecord>;
  communityThemes: Table<ThemeRecord>;
  themeSubmissions: Table<ThemeSubmissionRecord>;
  profileVisits: Table<ProfileVisitRecord>;
  // ── The sign-in page's photography (migration 021) ───────────────────────
  signinSlides: Table<SigninSlideRecord>;
  signinPageSettings: Table<SigninSettingsRecord>;
  // ── Billing: invoices prepared by hand (migration 023) ───────────────────
  billingInvoices: Table<BillingInvoice>;
  billingSettings: Table<BillingSettingsRecord>;
}

/** The single row of what the billing PDF prints about ARTINU (023_billing.sql). */
export type BillingSettingsRecord = { id: string } & Omit<BillingSettings, never>;

/**
 * One APPRECIATE. An account's when `userId` is set; otherwise a signed-out
 * browser's, identified only by an HMAC of its random visitor id. `ipHash` is an
 * HMAC of the address, used for the per-network caps and never reversible.
 */
export interface AppreciationRecord {
  id: string;
  artworkId: string;
  userId: string | null;
  visitorHash: string | null;
  ipHash: string | null;
  createdAt: string;
}

export interface CommentRecord {
  id: string;
  artworkId: string;
  userId: string;
  body: string;
  status: 'visible' | 'hidden';
  hiddenBy: string | null;
  hiddenAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocationRecord {
  id: string;
  slug: string;
  name: string;
  category: LocationCategory;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  pin: string | null;
  country: string;
  latitude: number;
  longitude: number;
  logoUrl: string | null;
  coverUrl: string | null;
  /** Photographs of the space and the frames on its walls. */
  photoUrls: string[];
  description: string | null;
  phone: string | null;
  email: string | null;
  websiteUrl: string | null;
  mapsUrl: string | null;
  status: LocationStatus;
  spaceId: string | null;
  cafeId: string | null;
  branch: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocationInstallationRecord {
  id: string;
  locationId: string;
  artworkId: string;
  state: InstallationState;
  /** YYYY-MM-DD. */
  installedAt: string | null;
  removedAt: string | null;
  placement: string | null;
  frameStyle: string | null;
  /**
   * 'A4' | 'A3', and 'portrait' | 'landscape' (null: as the photograph is).
   * Migration 022. Optional because a database without 022 has no such
   * columns: rows then read without them, and nothing writes them unset.
   */
  printSize?: PrintSize | null;
  frameOrientation?: FrameOrientation | null;
  notes: string | null;
  orderId: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ThemeRecord {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  /** YYYY-MM-DD. */
  startsOn: string | null;
  endsOn: string | null;
  status: ThemeStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ThemeSubmissionRecord {
  id: string;
  themeId: string;
  artworkId: string;
  userId: string;
  note: string | null;
  createdAt: string;
}

export interface ProfileVisitRecord {
  id: string;
  artistId: string;
  visitorHash: string;
  /** YYYY-MM-DD - one row per visitor per profile per day. */
  visitedOn: string;
  createdAt: string;
}

const TABLE_NAMES = [
  'users',
  'profiles',
  'spaces',
  'artworks',
  'orders',
  'payments',
  'invoices',
  'coupons',
  'installations',
  'rotations',
  'notifications',
  'payouts',
  'supportTickets',
  'consultations',
  'applications',
  'auditLogs',
  'wishlists',
  'follows',
  'otpChallenges',
  'tokens',
  'uiContent',
  'heroSlides',
  'featuredCollections',
  'cafes',
  'collaborationSlides',
  'errorLogs',
  'employees',
  'frames',
  'frameMovements',
  'mailLog',
  'warnings',
  'removalRequests',
  'clients',
  'supportSessions',
  'expenseCategories',
  'expenses',
  'expensePayments',
  'artworkAppreciations',
  'artworkComments',
  'locations',
  'locationInstallations',
  'communityThemes',
  'themeSubmissions',
  'profileVisits',
  'signinSlides',
  'signinPageSettings',
  'billingInvoices',
  'billingSettings',
] as const;

export type TableName = (typeof TABLE_NAMES)[number];

/**
 * The unique indexes of migration 020, enforced by the in-memory store too, so
 * duplicate protection is tested against the same rules production has.
 */
const MEMORY_UNIQUE_RULES: Partial<Record<TableName, UniqueRule<any>[]>> = {
  artworkAppreciations: [
    { name: 'artwork_appreciations_user_key', fields: ['artworkId', 'userId'] },
    { name: 'artwork_appreciations_visitor_key', fields: ['artworkId', 'visitorHash'] },
  ],
  locations: [{ name: 'locations_slug_key', fields: ['slug'] }],
  locationInstallations: [
    {
      name: 'location_installations_current_key',
      fields: ['locationId', 'artworkId'],
      where: (row: LocationInstallationRecord) => row.state === 'draft' || row.state === 'active',
    },
  ],
  communityThemes: [{ name: 'community_themes_slug_key', fields: ['slug'] }],
  themeSubmissions: [{ name: 'theme_submissions_theme_artwork_key', fields: ['themeId', 'artworkId'] }],
  profileVisits: [{ name: 'profile_visits_daily_key', fields: ['artistId', 'visitorHash', 'visitedOn'] }],
  // 021_signin_page.sql
  signinSlides: [{ name: 'signin_slides_artwork_key', fields: ['artworkId'] }],
  // 023_billing.sql - a number and a running number are each used once.
  billingInvoices: [
    { name: 'billing_invoices_number_key', fields: ['number'] },
    { name: 'billing_invoices_sequence_key', fields: ['branchCode', 'sequence'] },
  ],
};

/** camelCase in code, snake_case as the Postgres table name. */
const sqlName = (name: string) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

// ── Dev-time persistence ─────────────────────────────────────────────────────
// The memory driver keeps everything in process; without this, every `tsx watch`
// restart would throw away the orders you just placed. Writes are debounced.

const dataFile = env.MEMORY_DATA_FILE
  ? path.resolve(env.MEMORY_DATA_FILE)
  : path.join(env.serverRoot, '.data', 'db.json');
let persistTimer: NodeJS.Timeout | null = null;
let memoryTables: Partial<Record<TableName, MemoryTable<any>>> = {};

function writeSnapshot() {
  try {
    mkdirSync(path.dirname(dataFile), { recursive: true });
    const snapshot = Object.fromEntries(
      Object.entries(memoryTables).map(([name, table]) => [name, table?.snapshot() ?? []]),
    );
    writeFileSync(dataFile, JSON.stringify(snapshot), 'utf8');
  } catch (error) {
    logger.warn('Could not persist the in-memory store', error);
  }
}

function persist() {
  if (env.DATA_DRIVER !== 'memory' || !env.MEMORY_PERSIST) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(writeSnapshot, 400);
}

/** Writes a pending in-memory snapshot now - for a script about to exit. */
export function flushPersistedStore() {
  if (!persistTimer) return;
  clearTimeout(persistTimer);
  persistTimer = null;
  writeSnapshot();
}

function restore(): boolean {
  if (env.DATA_DRIVER !== 'memory' || !env.MEMORY_PERSIST || !existsSync(dataFile)) return false;
  try {
    const raw = JSON.parse(readFileSync(dataFile, 'utf8')) as Record<string, unknown[]>;
    let restored = 0;
    for (const name of TABLE_NAMES) {
      const rows = raw[name];
      if (Array.isArray(rows)) {
        memoryTables[name]?.restore(rows as { id: string }[]);
        restored += rows.length;
      }
    }
    // An empty file is the same as no file — let the seeder run.
    return restored > 0;
  } catch (error) {
    logger.warn('Could not read the persisted store - starting fresh', error);
    return false;
  }
}

let supabaseAdmin: SupabaseClient | null = null;

/** The service-role client, available only when DATA_DRIVER=supabase. */
export function supabaseClient(): SupabaseClient | null {
  return supabaseAdmin;
}

// ── Read-only mode ───────────────────────────────────────────────────────────
// READ_ONLY_MODE=true. Against a real database the lock is on from the first
// line that touches it; against the in-process store the boot locks it once
// the demo seed is in (index.ts), because that store never leaves the process.

let writesLocked = env.READ_ONLY_MODE && env.DATA_DRIVER === 'supabase';

export function lockWrites() {
  writesLocked = true;
}

export function writesAreLocked(): boolean {
  return writesLocked;
}

/** The refusal every blocked write gets, from the API guard down to the tables. */
export function readOnlyRefusal(): HttpError {
  return new HttpError(
    403,
    env.DATA_DRIVER === 'supabase'
      ? 'Read-only mode: this would change the live ARTINU database, and changes are disabled in local development. Nothing was saved.'
      : 'Read-only mode: changes are disabled on this server. Nothing was saved.',
    'read_only_mode',
  );
}

/** For writes that do not go through a table: storage, RPCs, mail. */
export function assertWritable(what: string) {
  if (!writesLocked) return;
  logger.warn(`read-only mode: refused ${what}`);
  throw readOnlyRefusal();
}

const WRITES = new Set(['insert', 'insertMany', 'update', 'remove', 'clear', 'reset']);

/**
 * A table whose writes are refused while the lock is on. Below the services on
 * purpose: a guard on HTTP methods alone would miss the GETs that write as a
 * side effect (a view counter, an audit entry for an export).
 */
function guarded<T extends { id: string }>(table: Table<T>): Table<T> {
  return new Proxy(table, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof value !== 'function') return value;
      if (typeof property === 'string' && WRITES.has(property)) {
        return (...args: unknown[]) => {
          if (writesLocked) {
            logger.warn(`read-only mode: refused ${target.name}.${property}`);
            return Promise.reject(readOnlyRefusal());
          }
          return value.apply(target, args);
        };
      }
      return value.bind(target);
    },
  });
}

/**
 * Tables whose reads are remembered for a short while (database/read-cache.ts).
 *
 * The catalogue and the venues: read in full by most requests, changed rarely
 * and only through this API. Left out on purpose: sign-in and accounts (users,
 * tokens, OTP challenges), money (payments, invoices, billing), anything used
 * as a claim marker or a log (audit_logs, mail and error logs), notifications
 * and per-person lists, where a moment's staleness would be noticed.
 */
const CACHED_TABLES: ReadonlySet<TableName> = new Set<TableName>([
  'artworks',
  'profiles',
  'follows',
  'orders',
  'spaces',
  'installations',
  'locations',
  'locationInstallations',
  'frames',
  'communityThemes',
  'artworkAppreciations',
  'artworkComments',
  'uiContent',
  'heroSlides',
  'featuredCollections',
  'cafes',
  'collaborationSlides',
  'signinSlides',
]);

/** Updates that only bump these fields are counters, applied to remembered rows in place. */
const COUNTER_FIELDS: Partial<Record<TableName, string[]>> = { artworks: ['views'] };

const cachedTables = new Map<TableName, CachedTable<any>>();

/**
 * For code that writes to a table without going through it (an RPC, a
 * conditional update): the remembered reads of that table are dropped.
 */
export function forgetCachedReads(name: TableName): void {
  cachedTables.get(name)?.forget();
}

function buildTables(): Database {
  const wrap = <T extends { id: string }>(table: Table<T>) => (env.READ_ONLY_MODE ? guarded(table) : table);

  if (env.DATA_DRIVER === 'supabase') {
    const client = createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    supabaseAdmin = client;
    const make = <T extends { id: string }>(name: TableName) => {
      const table: Table<T> = new SupabaseTable<T>(sqlName(name), client);
      if (!env.DB_READ_CACHE || !CACHED_TABLES.has(name)) return wrap(table);
      const cached = new CachedTable<T>(table, new Set(COUNTER_FIELDS[name] ?? []));
      cachedTables.set(name, cached);
      return wrap(cached);
    };
    return Object.fromEntries(
      TABLE_NAMES.map((name) => [name, make(name)]),
    ) as unknown as Database;
  }

  memoryTables = Object.fromEntries(
    TABLE_NAMES.map((name) => [name, new MemoryTable(name, persist, MEMORY_UNIQUE_RULES[name] ?? [])]),
  ) as Partial<Record<TableName, MemoryTable<any>>>;

  // The raw tables stay in `memoryTables` for persistence; services get these.
  return Object.fromEntries(
    Object.entries(memoryTables).map(([name, table]) => [name, wrap(table!)]),
  ) as unknown as Database;
}

export const db: Database = buildTables();

/** True when a previous session's data was restored from disk. */
export const restoredFromDisk = restore();

export function isSeeded(): Promise<boolean> {
  return db.users.count().then((count) => count > 0);
}

/** Wipes the persisted dev store — used by `npm run seed -- --fresh`. */
export function clearPersistedStore() {
  try {
    if (existsSync(dataFile)) writeFileSync(dataFile, '{}', 'utf8');
  } catch {
    /* nothing to clear */
  }
}
