/**
 * Community, discovery, the Explore map and ARTINU in Spaces - the contract.
 *
 * Every figure these types carry is counted from rows (appreciations, follows,
 * comments, installations); none is a stored running total that could drift
 * from what it counts, the same rule follower totals already follow.
 */
import { z } from 'zod';
import { GALLERY_CATEGORIES } from './constants.js';
import type { GalleryCategory, ImageVariants, TrendPoint } from './types.js';

// ── Physical ARTINU locations ───────────────────────────────────────────────

export const LOCATION_CATEGORIES = ['cafe', 'restaurant', 'home', 'office', 'hotel', 'other'] as const;
export type LocationCategory = (typeof LOCATION_CATEGORIES)[number];

export const LOCATION_CATEGORY_LABELS: Record<LocationCategory, string> = {
  cafe: 'Cafe',
  restaurant: 'Restaurant',
  home: 'Home',
  office: 'Corporate office',
  hotel: 'Hotel',
  other: 'Other space',
};

/** Section headings in ARTINU in Spaces. */
export const LOCATION_CATEGORY_PLURALS: Record<LocationCategory, string> = {
  cafe: 'Cafes',
  restaurant: 'Restaurants',
  home: 'Homes',
  office: 'Corporate Offices',
  hotel: 'Hotels',
  other: 'Other Spaces',
};

export const LOCATION_STATUSES = ['active', 'inactive'] as const;
export type LocationStatus = (typeof LOCATION_STATUSES)[number];

/**
 * A photograph's place in a space. `draft` is being prepared and is not public;
 * `active` is on the wall and shown in ARTINU in Spaces; `removed` is history.
 */
export const INSTALLATION_STATES = ['draft', 'active', 'removed'] as const;
export type InstallationState = (typeof INSTALLATION_STATES)[number];

/** The sizes ARTINU prints and frames at (migration 022). */
export const PRINT_SIZES = ['A4', 'A3'] as const;
export type PrintSize = (typeof PRINT_SIZES)[number];

/** Which way a frame hangs. Null on an installation means "as the photograph is". */
export const FRAME_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type FrameOrientation = (typeof FRAME_ORIENTATIONS)[number];

export const INSTALLATION_STATE_LABELS: Record<InstallationState, string> = {
  draft: 'Draft',
  active: 'On display',
  removed: 'Removed',
};

// ── Feed and discovery ──────────────────────────────────────────────────────

export const FEED_TABS = ['for_you', 'following', 'latest', 'featured', 'nearby'] as const;
export type FeedTab = (typeof FEED_TABS)[number];

export const FEED_TAB_LABELS: Record<FeedTab, string> = {
  for_you: 'For You',
  following: 'Following',
  latest: 'Latest',
  featured: 'Featured',
  nearby: 'Nearby',
};

export const DISCOVERY_GROUPS = [
  'around_bengaluru',
  'new',
  'architecture',
  'nature',
  'street',
  'travel',
  'featured',
] as const;
export type DiscoveryGroup = (typeof DISCOVERY_GROUPS)[number];

export const DISCOVERY_GROUP_LABELS: Record<DiscoveryGroup, string> = {
  around_bengaluru: 'Photographers around Bangalore',
  new: 'New photographers',
  architecture: 'Architecture photographers',
  nature: 'Nature photographers',
  street: 'Street photographers',
  travel: 'Travel photographers',
  featured: 'Featured ARTINU artists',
};

/** The gallery category a genre-based discovery group is about. */
export const DISCOVERY_GROUP_CATEGORY: Partial<Record<DiscoveryGroup, GalleryCategory>> = {
  architecture: 'architecture',
  nature: 'nature',
  street: 'street',
  travel: 'travel',
};

/** "New" means joined within this many days. */
export const NEW_PHOTOGRAPHER_DAYS = 60;

/**
 * Anonymous appreciations reach the photographer as milestones, not one
 * notification per visitor - an inbox nobody can read is no notification.
 */
export const APPRECIATION_MILESTONES = [1, 5, 10, 25, 50, 100, 250, 500, 1000] as const;

export const COMMENT_MAX_LENGTH = 1000;

/** The header an anonymous visitor's id travels in. */
export const VISITOR_HEADER = 'x-artinu-visitor';

export const THEME_STATUSES = ['draft', 'published', 'archived'] as const;
export type ThemeStatus = (typeof THEME_STATUSES)[number];

/** Great-circle distance in kilometres. */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ── Shapes ──────────────────────────────────────────────────────────────────

export interface CommunityArtist {
  id: string;
  slug: string;
  name: string;
  avatarUrl?: string | null;
  city?: string | null;
  photographerCode?: string | null;
  featured: boolean;
}

/** An approved photograph as the community shows it. */
export interface CommunityPost {
  id: string;
  title: string;
  /** The photographer's story, or the description when there is no story. */
  caption: string | null;
  imageUrl: string;
  thumbnailUrl: string;
  imageVariants?: ImageVariants | null;
  width: number;
  height: number;
  orientation: string;
  dominantColor: string;
  category: GalleryCategory;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  photoId: string | null;
  featured: boolean;
  views: number;
  appreciations: number;
  comments: number;
  /** By this viewer - their account, or this browser when signed out. */
  appreciated: boolean;
  /** Signed-in viewers only; always false for visitors. */
  saved: boolean;
  createdAt: string;
  artist: CommunityArtist;
  /** Nearby tab only. */
  distanceKm?: number | null;
  /** The ARTINU spaces where this photograph hangs right now. */
  displayedAt?: { slug: string; name: string }[];
}

export interface AppreciationState {
  artworkId: string;
  appreciated: boolean;
  count: number;
}

export interface CommunityComment {
  id: string;
  artworkId: string;
  body: string;
  status: 'visible' | 'hidden';
  createdAt: string;
  mine: boolean;
  author: { id: string; name: string; avatarUrl?: string | null; slug?: string | null; role: string };
}

export interface PortfolioPreview {
  id: string;
  title: string;
  thumbnailUrl: string;
  imageVariants?: ImageVariants | null;
  dominantColor: string;
}

/** A photographer card in Discover and the sidebar. */
export interface CommunityPhotographer {
  id: string;
  slug: string;
  name: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  city?: string | null;
  country?: string | null;
  bio?: string | null;
  genres: string[];
  /** The category most of their approved work is filed under. */
  specialisation: GalleryCategory | null;
  photographerCode?: string | null;
  featured: boolean;
  photoCount: number;
  followers: number;
  appreciations: number;
  following: boolean;
  joinedAt: string;
  previews: PortfolioPreview[];
}

export interface CategoryTrend {
  category: GalleryCategory;
  label: string;
  /** Appreciations in the last 7 days, or approved photographs when nothing was appreciated. */
  count: number;
}

export interface CommunityThemeSummary {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  startsOn: string | null;
  endsOn: string | null;
  status: ThemeStatus;
  /** Published and today falls between its dates. */
  active: boolean;
  submissions: number;
}

export interface CommunityAnnouncement {
  id: string;
  title: string;
  body: string;
  sentAt: string;
}

export interface CommunitySidebar {
  /** One featured photographer, rotating weekly through the curated list. */
  spotlight: (CommunityPhotographer & { introduction: string | null }) | null;
  featuredPhotographers: CommunityPhotographer[];
  newArtists: CommunityPhotographer[];
  recommended: CommunityPhotographer[];
  trendingCategories: CategoryTrend[];
  themes: CommunityThemeSummary[];
  featuredPhotographs: CommunityPost[];
  announcements: CommunityAnnouncement[];
}

// ── Map and spaces ──────────────────────────────────────────────────────────

export interface MapPhoto {
  id: string;
  title: string;
  thumbnailUrl: string;
  imageUrl: string;
  imageVariants?: ImageVariants | null;
  latitude: number;
  longitude: number;
  location: string | null;
  category: GalleryCategory;
  appreciations: number;
  appreciated: boolean;
  artist: { id: string; slug: string; name: string; avatarUrl?: string | null };
}

export interface PublicLocation {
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
  /** Photographs of the space and the frames on its walls - pictures OF the installation. */
  photoUrls: string[];
  description: string | null;
  phone: string | null;
  websiteUrl: string | null;
  mapsUrl: string | null;
  /** Photographs on display there now. */
  installationCount: number;
  photographerCount: number;
}

export interface InstalledArtwork {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl: string;
  imageVariants?: ImageVariants | null;
  width: number;
  height: number;
  orientation: string;
  dominantColor: string;
  photoId: string | null;
}

/** One photograph on one wall - what ARTINU in Spaces renders in a frame. */
export interface SpaceInstallation {
  id: string;
  installedAt: string | null;
  placement: string | null;
  frameStyle: string | null;
  printSize: PrintSize | null;
  frameOrientation: FrameOrientation | null;
  artwork: InstalledArtwork;
  artist: CommunityArtist;
  location: Pick<
    PublicLocation,
    'id' | 'slug' | 'name' | 'category' | 'addressLine1' | 'addressLine2' | 'city' | 'state' | 'pin' | 'country'
  >;
}

export interface LocationDetail extends PublicLocation {
  installations: SpaceInstallation[];
  photographers: CommunityArtist[];
}

export interface MapData {
  photos: MapPhoto[];
  locations: PublicLocation[];
}

export interface PlaceResult {
  label: string;
  latitude: number;
  longitude: number;
}

// ── Administration ──────────────────────────────────────────────────────────

export interface AdminLocation extends PublicLocation {
  status: LocationStatus;
  email: string | null;
  spaceId: string | null;
  cafeId: string | null;
  branch: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  totalInstallations: number;
  canEdit: boolean;
  canDelete: boolean;
}

export interface AdminInstallation {
  id: string;
  state: InstallationState;
  installedAt: string | null;
  removedAt: string | null;
  placement: string | null;
  frameStyle: string | null;
  printSize: PrintSize | null;
  frameOrientation: FrameOrientation | null;
  notes: string | null;
  orderId: string | null;
  createdAt: string;
  updatedAt: string;
  artwork: InstalledArtwork & { status: string };
  artist: CommunityArtist;
  location: { id: string; slug: string; name: string; category: LocationCategory; city: string; status: LocationStatus };
}

export interface InstallationHistoryEntry {
  id: string;
  action: string;
  actorEmail: string | null;
  createdAt: string;
  summary: string;
}

// ── Themes ──────────────────────────────────────────────────────────────────

export interface ThemeSubmission {
  id: string;
  themeId: string;
  note: string | null;
  createdAt: string;
  post: CommunityPost;
}

export interface CommunityThemeDetail extends CommunityThemeSummary {
  entries: ThemeSubmission[];
  /** Artwork ids the signed-in photographer has entered. */
  mySubmissions: string[];
}

// ── Activity and insights ───────────────────────────────────────────────────

export type ActivityKind = 'appreciation' | 'comment' | 'follow' | 'installation' | 'theme_submission';

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  at: string;
  text: string;
  link: string | null;
  actor?: { name: string; avatarUrl?: string | null; slug?: string | null } | null;
  artwork?: { id: string; title: string; thumbnailUrl: string } | null;
}

export interface PhotographerInsights {
  photographs: number;
  views: number;
  appreciations: number;
  appreciationsThisWeek: number;
  comments: number;
  followers: number;
  followersThisWeek: number;
  profileVisits: number;
  profileVisitsThisWeek: number;
  installations: number;
  appreciationTrend: TrendPoint[];
  topPhotographs: { id: string; title: string; thumbnailUrl: string; views: number; appreciations: number; comments: number }[];
  recentActivity: ActivityItem[];
}

export interface CommunityInsights {
  days: number;
  totals: {
    photographers: number;
    activePhotographers: number;
    newRegistrations: number;
    weeklyActivePhotographers: number;
    photographsUploaded: number;
    photographsApproved: number;
    appreciations: number;
    appreciationsInRange: number;
    comments: number;
    follows: number;
    installations: number;
    partnerLocations: number;
    cities: number;
  };
  registrationsTrend: TrendPoint[];
  uploadsTrend: TrendPoint[];
  appreciationsTrend: TrendPoint[];
  mostAppreciated: { id: string; title: string; thumbnailUrl: string; artistName: string; appreciations: number }[];
  mostActive: { id: string; name: string; slug: string; uploads: number; appreciationsReceived: number; comments: number }[];
  coverage: { city: string; locations: number; installations: number }[];
  categoryMix: { category: GalleryCategory; count: number }[];
}

// ── Validation ──────────────────────────────────────────────────────────────

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-11-02');

/** A full web address, or a path on this site (project assets). */
const webAddressValue = z
  .string()
  .trim()
  .max(500)
  .refine((value) => /^https?:\/\/\S+$/i.test(value) || /^\/\S*$/.test(value), 'Enter a full web address');
const webAddress = webAddressValue.nullable().optional();

const text = (max: number) => z.string().trim().max(max).nullable().optional();

export const feedQuerySchema = z.object({
  tab: z.enum(FEED_TABS).default('for_you'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(30).default(12),
  category: z.enum(GALLERY_CATEGORIES).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(1000).default(100),
});
export type FeedQuery = z.infer<typeof feedQuerySchema>;

export const commentInputSchema = z
  .object({ body: z.string().trim().min(1, 'Write something first').max(COMMENT_MAX_LENGTH) })
  .strict();

export const commentModerationSchema = z.object({ status: z.enum(['visible', 'hidden']) }).strict();

export const discoveryQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  group: z.enum(DISCOVERY_GROUPS).optional(),
  category: z.enum(GALLERY_CATEGORIES).optional(),
  city: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(200).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(18),
});
export type DiscoveryQuery = z.infer<typeof discoveryQuerySchema>;

export const mapQuerySchema = z.object({
  category: z.enum(GALLERY_CATEGORIES).optional(),
  q: z.string().trim().max(80).optional(),
});

export const inSpacesQuerySchema = z.object({
  category: z.enum(LOCATION_CATEGORIES).optional(),
  city: z.string().trim().max(80).optional(),
  /** One photographer's framed work only: their profile and their Studio. */
  artist: z.string().uuid().optional(),
});

export const placeSearchSchema = z.object({
  q: z.string().trim().min(2).max(120),
  limit: z.coerce.number().int().min(1).max(8).default(5),
});

export const locationInputSchema = z
  .object({
    name: z.string().trim().min(2, 'Name the space').max(120),
    category: z.enum(LOCATION_CATEGORIES),
    addressLine1: z.string().trim().min(3, 'Enter the street address').max(200),
    addressLine2: text(200),
    city: z.string().trim().min(2, 'Enter the city').max(80),
    state: text(80),
    pin: text(12),
    country: z.string().trim().min(2).max(80).default('India'),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    logoUrl: webAddress,
    coverUrl: webAddress,
    photoUrls: z.array(webAddressValue).max(12, 'Up to 12 photographs of the space').optional(),
    description: text(1500),
    phone: text(30),
    email: z.string().trim().email('Enter a valid email').max(160).nullable().optional(),
    websiteUrl: webAddress,
    mapsUrl: webAddress,
    status: z.enum(LOCATION_STATUSES).default('active'),
    spaceId: z.string().uuid().nullable().optional(),
    cafeId: z.string().uuid().nullable().optional(),
    branch: text(60),
  })
  .strict();
export type LocationInput = z.infer<typeof locationInputSchema>;

export const locationUpdateSchema = locationInputSchema
  .partial()
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, { message: 'Nothing to update' });

export const installationCreateSchema = z
  .object({
    locationId: z.string().uuid(),
    artworkIds: z.array(z.string().uuid()).min(1, 'Choose at least one photograph').max(40),
    installedAt: isoDate.nullable().optional(),
    placement: text(120),
    frameStyle: text(80),
    printSize: z.enum(PRINT_SIZES).nullable().optional(),
    frameOrientation: z.enum(FRAME_ORIENTATIONS).nullable().optional(),
    notes: text(1000),
    orderId: z.string().uuid().nullable().optional(),
    publish: z.boolean().default(true),
  })
  .strict();
export type InstallationCreateInput = z.infer<typeof installationCreateSchema>;

export const installationUpdateSchema = z
  .object({
    locationId: z.string().uuid(),
    artworkId: z.string().uuid(),
    state: z.enum(INSTALLATION_STATES),
    installedAt: isoDate.nullable(),
    removedAt: isoDate.nullable(),
    placement: text(120),
    frameStyle: text(80),
    printSize: z.enum(PRINT_SIZES).nullable(),
    frameOrientation: z.enum(FRAME_ORIENTATIONS).nullable(),
    notes: text(1000),
    orderId: z.string().uuid().nullable(),
  })
  .partial()
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, { message: 'Nothing to update' });
export type InstallationUpdateInput = z.infer<typeof installationUpdateSchema>;

export const installationListQuerySchema = z.object({
  locationId: z.string().uuid().optional(),
  state: z.enum(INSTALLATION_STATES).optional(),
  q: z.string().trim().max(80).optional(),
});

export const themeInputSchema = z
  .object({
    title: z.string().trim().min(3, 'Give the theme a title').max(80),
    description: text(600),
    coverUrl: webAddress,
    startsOn: isoDate.nullable().optional(),
    endsOn: isoDate.nullable().optional(),
    status: z.enum(THEME_STATUSES).default('draft'),
  })
  .strict();
export type ThemeInput = z.infer<typeof themeInputSchema>;

export const themeUpdateSchema = themeInputSchema
  .partial()
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, { message: 'Nothing to update' });

export const themeSubmissionSchema = z
  .object({ artworkId: z.string().uuid(), note: text(280) })
  .strict();

export const insightsQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(365).default(30),
});
