import { z } from 'zod';
import type { ImageVariants } from './types.js';

/**
 * The sign-in page's photography: the carousel beside the form and the
 * photograph behind the whole page, curated from Console → Sign-in page.
 *
 * Slides reference an approved artwork - never a copy of it - so a photograph
 * that is taken down, rejected or deleted leaves the sign-in page with it.
 */

export const SIGNIN_LIMITS = {
  intervalSeconds: { min: 3, max: 30 },
  /** Darkness of the overlay on the background photograph, in percent. */
  overlay: { min: 0, max: 85 },
  /** Blur on the background photograph, in CSS pixels. */
  blur: { min: 0, max: 24 },
  title: { max: 120 },
  caption: { max: 280 },
  slides: { max: 24 },
} as const;

export const SIGNIN_TRANSITIONS = ['fade', 'slide'] as const;
export type SigninTransition = (typeof SIGNIN_TRANSITIONS)[number];

export const DEFAULT_SIGNIN_SETTINGS = {
  intervalSeconds: 5,
  autoplay: true,
  pauseOnHover: true,
  transition: 'fade' as SigninTransition,
  backgroundArtworkId: null as string | null,
  overlay: 45,
  blur: 6,
};

// ── What the sign-in page reads ─────────────────────────────────────────────

/** One photograph as the public sign-in page shows it - nothing private. */
export interface SigninPhoto {
  imageUrl: string;
  thumbnailUrl: string;
  imageVariants?: ImageVariants | null;
  width: number;
  height: number;
  title: string;
  /** Null when the photographer's profile is gone: no byline rather than an invented one. */
  photographer: string | null;
  location: string | null;
}

export interface SigninSlidePublic extends SigninPhoto {
  /** The slide's id, or the artwork's when the page chose the photographs itself. */
  key: string;
  caption: string | null;
}

export interface SigninPagePublic {
  settings: {
    intervalMs: number;
    autoplay: boolean;
    pauseOnHover: boolean;
    transition: SigninTransition;
  };
  background: (SigninPhoto & { overlay: number; blur: number }) | null;
  slides: SigninSlidePublic[];
  /** `curated` when staff chose the slides; `gallery` when none are active yet. */
  source: 'curated' | 'gallery';
}

// ── What Console reads ──────────────────────────────────────────────────────

export interface SigninSlideAdmin {
  id: string;
  artworkId: string;
  position: number;
  isActive: boolean;
  titleOverride: string | null;
  caption: string | null;
  createdAt: string;
  updatedAt: string;
  updatedByName: string | null;
  artwork: SigninPhoto & {
    status: string;
    description: string | null;
  };
  /** False when the photograph is no longer approved - it is then skipped publicly. */
  publishable: boolean;
}

export interface SigninSettings {
  intervalSeconds: number;
  autoplay: boolean;
  pauseOnHover: boolean;
  transition: SigninTransition;
  backgroundArtworkId: string | null;
  overlay: number;
  blur: number;
  updatedAt: string | null;
  updatedByName: string | null;
  background: (SigninPhoto & { status: string }) | null;
}

// ── Validation ──────────────────────────────────────────────────────────────

const title = z.string().trim().min(1, 'Give the slide a title').max(SIGNIN_LIMITS.title.max).nullable().optional();
const caption = z.string().trim().max(SIGNIN_LIMITS.caption.max).nullable().optional();

export const signinSlideCreateSchema = z.object({
  artworkId: z.string().uuid(),
  titleOverride: title,
  caption,
  isActive: z.boolean().optional(),
});
export type SigninSlideCreateInput = z.infer<typeof signinSlideCreateSchema>;

export const signinSlideUpdateSchema = z.object({
  titleOverride: title,
  caption,
  isActive: z.boolean().optional(),
});
export type SigninSlideUpdateInput = z.infer<typeof signinSlideUpdateSchema>;

export const signinSlideOrderSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(SIGNIN_LIMITS.slides.max),
});

const bounded = (limits: { min: number; max: number }) => z.coerce.number().int().min(limits.min).max(limits.max);

export const signinSettingsSchema = z.object({
  intervalSeconds: bounded(SIGNIN_LIMITS.intervalSeconds),
  autoplay: z.boolean(),
  pauseOnHover: z.boolean(),
  transition: z.enum(SIGNIN_TRANSITIONS),
  backgroundArtworkId: z.string().uuid().nullable(),
  overlay: bounded(SIGNIN_LIMITS.overlay),
  blur: bounded(SIGNIN_LIMITS.blur),
});
export type SigninSettingsInput = z.infer<typeof signinSettingsSchema>;
