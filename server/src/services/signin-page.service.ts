import {
  DEFAULT_SIGNIN_SETTINGS,
  SIGNIN_LIMITS,
  type Artwork,
  type SigninPagePublic,
  type SigninPhoto,
  type SigninSettings,
  type SigninSettingsInput,
  type SigninSlideAdmin,
  type SigninSlideCreateInput,
  type SigninSlideUpdateInput,
} from '@artinu/shared';
import { db, type SigninSettingsRecord, type SigninSlideRecord } from '@/database/db';
import { recordAudit } from '@/services/audit.service';
import { badRequest, conflict, isUniqueViolation, notFound } from '@/utils/errors';
import { logger } from '@/utils/logger';

/**
 * The sign-in page's photography (Console → Sign-in page).
 *
 * Every photograph is an approved artwork, referenced - never copied. The
 * public read returns only active slides whose artwork is still approved, with
 * nothing beyond what the public gallery already shows. With no active slides
 * the page uses the gallery's most popular landscape photographs, and with no
 * background chosen it uses one of those, so the page is never empty and never
 * shows anything that is not real ARTINU work.
 */

const SETTINGS_ID = 'default';
const GALLERY_SLIDES = 6;

type Actor = { id: string; email: string };

const byPosition = (a: SigninSlideRecord, b: SigninSlideRecord) => a.position - b.position || a.createdAt.localeCompare(b.createdAt);
const popularity = (artwork: Artwork) => artwork.likes + artwork.selections * 20 + artwork.views / 10;
/** Sharp enough to fill half a screen: a large original, or a host that resizes. */
const sharp = (artwork: Artwork) => artwork.width >= 1200 || /picsum\.photos|unsplash\.com/.test(artwork.imageUrl);
const sameText = (a: string | null | undefined, b: string | null | undefined) => (a ?? '').trim() === (b ?? '').trim();

/*
  The public page must keep working if the code is deployed before
  021_signin_page.sql: a missing table reads as "nothing curated, defaults",
  logged once rather than on every visit.
*/
let warnedMissing = false;
async function tolerant<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!warnedMissing) {
      warnedMissing = true;
      logger.warn('Sign-in page tables are unreadable - is 021_signin_page.sql applied? Using defaults.', error);
    }
    return fallback;
  }
}

async function namesFor(userIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const profiles = await db.profiles.find({ where: { userId: ids } });
  return new Map(
    profiles
      .map((profile) => [profile.userId, (profile.displayName || profile.fullName || '').trim()] as const)
      .filter(([, name]) => Boolean(name)),
  );
}

function photoOf(artwork: Artwork, names: Map<string, string>): SigninPhoto {
  return {
    imageUrl: artwork.imageUrl,
    thumbnailUrl: artwork.thumbnailUrl,
    imageVariants: artwork.imageVariants ?? null,
    width: artwork.width,
    height: artwork.height,
    title: artwork.title,
    photographer: names.get(artwork.artistId) ?? null,
    location: artwork.location?.trim() || null,
  };
}

function settingsOf(record: SigninSettingsRecord | null) {
  return {
    intervalSeconds: record?.intervalSeconds ?? DEFAULT_SIGNIN_SETTINGS.intervalSeconds,
    autoplay: record?.autoplay ?? DEFAULT_SIGNIN_SETTINGS.autoplay,
    pauseOnHover: record?.pauseOnHover ?? DEFAULT_SIGNIN_SETTINGS.pauseOnHover,
    transition: record?.transition ?? DEFAULT_SIGNIN_SETTINGS.transition,
    backgroundArtworkId: record?.backgroundArtworkId ?? null,
    overlay: record?.overlay ?? DEFAULT_SIGNIN_SETTINGS.overlay,
    blur: record?.blur ?? DEFAULT_SIGNIN_SETTINGS.blur,
  };
}

// ── The public sign-in page ──────────────────────────────────────────────────

export async function publicSigninPage(): Promise<SigninPagePublic> {
  const [record, slides] = await Promise.all([
    tolerant(() => db.signinPageSettings.byId(SETTINGS_ID), null),
    tolerant(() => db.signinSlides.find({ where: { isActive: true } }), [] as SigninSlideRecord[]),
  ]);
  const settings = settingsOf(record);

  const wanted = [...slides.map((slide) => slide.artworkId), ...(settings.backgroundArtworkId ? [settings.backgroundArtworkId] : [])];
  const referenced = wanted.length ? await db.artworks.find({ where: { id: wanted } }) : [];
  const approved = new Map(referenced.filter((artwork) => artwork.status === 'approved').map((artwork) => [artwork.id, artwork]));

  const curated = slides
    .sort(byPosition)
    .flatMap((slide) => {
      const artwork = approved.get(slide.artworkId);
      return artwork ? [{ key: slide.id, artwork, title: slide.titleOverride || artwork.title, caption: slide.caption || null }] : [];
    });

  // The gallery's own best landscape photographs - read only when needed.
  let pool: Artwork[] | null = null;
  const gallery = async () => {
    pool ??= (await db.artworks.find({ where: { status: 'approved' } }))
      .filter((artwork) => artwork.orientation === 'landscape' && sharp(artwork))
      .sort((a, b) => popularity(b) - popularity(a));
    return pool;
  };

  const chosen = curated.length
    ? curated
    : (await gallery()).slice(0, GALLERY_SLIDES).map((artwork) => ({ key: artwork.id, artwork, title: artwork.title, caption: null }));

  let backdrop = settings.backgroundArtworkId ? approved.get(settings.backgroundArtworkId) : undefined;
  if (!backdrop) {
    // A photograph the carousel is not also showing, where the gallery has one.
    const inCarousel = new Set(chosen.map((entry) => entry.artwork.id));
    const candidates = await gallery();
    backdrop = candidates.find((artwork) => !inCarousel.has(artwork.id)) ?? candidates.find((artwork) => artwork.id !== chosen[0]?.artwork.id) ?? candidates[0];
  }

  const names = await namesFor([...chosen.map((entry) => entry.artwork.artistId), ...(backdrop ? [backdrop.artistId] : [])]);

  return {
    settings: {
      intervalMs: settings.intervalSeconds * 1000,
      autoplay: settings.autoplay,
      pauseOnHover: settings.pauseOnHover,
      transition: settings.transition,
    },
    background: backdrop ? { ...photoOf(backdrop, names), overlay: settings.overlay, blur: settings.blur } : null,
    slides: chosen.map((entry) => ({ ...photoOf(entry.artwork, names), key: entry.key, title: entry.title, caption: entry.caption })),
    source: curated.length ? 'curated' : 'gallery',
  };
}

// ── Console ──────────────────────────────────────────────────────────────────

async function toAdmin(slides: SigninSlideRecord[]): Promise<SigninSlideAdmin[]> {
  const artworks = slides.length ? await db.artworks.find({ where: { id: slides.map((slide) => slide.artworkId) } }) : [];
  const byId = new Map(artworks.map((artwork) => [artwork.id, artwork]));
  const names = await namesFor([
    ...artworks.map((artwork) => artwork.artistId),
    ...slides.map((slide) => slide.updatedBy ?? slide.createdBy ?? ''),
  ]);
  return slides.sort(byPosition).flatMap((slide) => {
    const artwork = byId.get(slide.artworkId);
    if (!artwork) return [];
    return [
      {
        id: slide.id,
        artworkId: slide.artworkId,
        position: slide.position,
        isActive: slide.isActive,
        titleOverride: slide.titleOverride,
        caption: slide.caption,
        createdAt: slide.createdAt,
        updatedAt: slide.updatedAt,
        updatedByName: names.get(slide.updatedBy ?? slide.createdBy ?? '') ?? null,
        artwork: {
          ...photoOf(artwork, names),
          status: artwork.status,
          description: artwork.story?.trim() || artwork.description?.trim() || null,
        },
        publishable: artwork.status === 'approved',
      },
    ];
  });
}

export async function listSlides(): Promise<SigninSlideAdmin[]> {
  return toAdmin(await db.signinSlides.find());
}

async function approvedArtwork(id: string): Promise<Artwork> {
  const artwork = await db.artworks.byId(id);
  if (!artwork) throw notFound('That photograph');
  if (artwork.status !== 'approved') {
    throw badRequest('Only approved photographs from the public gallery can be used on the sign-in page.');
  }
  return artwork;
}

async function slideOrThrow(id: string): Promise<SigninSlideRecord> {
  const slide = await db.signinSlides.byId(id);
  if (!slide) throw notFound('That slide');
  return slide;
}

export async function addSlide(actor: Actor, input: SigninSlideCreateInput): Promise<SigninSlideAdmin> {
  const artwork = await approvedArtwork(input.artworkId);
  const existing = await db.signinSlides.find();
  if (existing.some((slide) => slide.artworkId === artwork.id)) throw conflict('That photograph is already in the sign-in carousel.');
  if (existing.length >= SIGNIN_LIMITS.slides.max) {
    throw badRequest(`The carousel holds up to ${SIGNIN_LIMITS.slides.max} photographs. Remove one first.`);
  }

  const now = new Date().toISOString();
  let slide: SigninSlideRecord;
  try {
    slide = await db.signinSlides.insert({
      artworkId: artwork.id,
      position: existing.reduce((max, entry) => Math.max(max, entry.position + 1), 0),
      isActive: input.isActive ?? true,
      // A title equal to the photograph's own is not an override: leaving it
      // empty lets a later correction of the photograph's title flow through.
      titleOverride: input.titleOverride && !sameText(input.titleOverride, artwork.title) ? input.titleOverride.trim() : null,
      caption: input.caption?.trim() || null,
      createdBy: actor.id,
      updatedBy: actor.id,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict('That photograph is already in the sign-in carousel.');
    throw error;
  }

  await recordAudit({
    actor,
    action: 'signin.slide_added',
    entity: 'signin_slide',
    entityId: slide.id,
    meta: { artworkId: artwork.id, title: artwork.title, active: slide.isActive },
  });
  const [admin] = await toAdmin([slide]);
  return admin!;
}

export async function updateSlide(actor: Actor, id: string, patch: SigninSlideUpdateInput): Promise<SigninSlideAdmin> {
  const slide = await slideOrThrow(id);
  const artwork = await db.artworks.byId(slide.artworkId);
  if (!artwork) throw notFound('That photograph');
  if (patch.isActive && artwork.status !== 'approved') {
    throw badRequest('That photograph is no longer approved, so it cannot be shown on the sign-in page.');
  }

  const changes: Partial<SigninSlideRecord> = {};
  if (patch.titleOverride !== undefined) {
    changes.titleOverride = patch.titleOverride && !sameText(patch.titleOverride, artwork.title) ? patch.titleOverride.trim() : null;
  }
  if (patch.caption !== undefined) changes.caption = patch.caption?.trim() || null;
  if (patch.isActive !== undefined) changes.isActive = patch.isActive;

  const changed = Object.keys(changes).filter(
    (key) => changes[key as keyof SigninSlideRecord] !== slide[key as keyof SigninSlideRecord],
  );
  if (!changed.length) return (await toAdmin([slide]))[0]!;

  const updated = await db.signinSlides.update(id, { ...changes, updatedBy: actor.id, updatedAt: new Date().toISOString() });
  await recordAudit({
    actor,
    action: patch.isActive !== undefined && changed.length === 1 && changed[0] === 'isActive'
      ? (patch.isActive ? 'signin.slide_activated' : 'signin.slide_deactivated')
      : 'signin.slide_updated',
    entity: 'signin_slide',
    entityId: id,
    meta: { artworkId: slide.artworkId, changed, before: Object.fromEntries(changed.map((key) => [key, slide[key as keyof SigninSlideRecord]])) },
  });
  return (await toAdmin([updated]))[0]!;
}

export async function removeSlide(actor: Actor, id: string): Promise<void> {
  const slide = await slideOrThrow(id);
  await db.signinSlides.remove(id);
  await recordAudit({
    actor,
    action: 'signin.slide_removed',
    entity: 'signin_slide',
    entityId: id,
    meta: { artworkId: slide.artworkId },
  });
}

export async function reorderSlides(actor: Actor, ids: string[]): Promise<SigninSlideAdmin[]> {
  const slides = await db.signinSlides.find();
  const known = new Set(slides.map((slide) => slide.id));
  // The whole list, each once: a partial or stale order would leave two slides
  // claiming the same place.
  if (ids.length !== known.size || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) {
    throw badRequest('The carousel changed while you were reordering it. Reload and try again.');
  }
  const now = new Date().toISOString();
  await Promise.all(
    ids.map((id, position) =>
      slides.find((slide) => slide.id === id)!.position === position
        ? null
        : db.signinSlides.update(id, { position, updatedBy: actor.id, updatedAt: now }),
    ),
  );
  await recordAudit({ actor, action: 'signin.slides_reordered', entity: 'signin_slide', meta: { order: ids } });
  return listSlides();
}

export async function getSettings(): Promise<SigninSettings> {
  const record = await db.signinPageSettings.byId(SETTINGS_ID);
  const settings = settingsOf(record);
  const artwork = settings.backgroundArtworkId ? await db.artworks.byId(settings.backgroundArtworkId) : null;
  const names = await namesFor([artwork?.artistId ?? '', record?.updatedBy ?? '']);
  return {
    ...settings,
    updatedAt: record?.updatedAt ?? null,
    updatedByName: record?.updatedBy ? (names.get(record.updatedBy) ?? null) : null,
    background: artwork ? { ...photoOf(artwork, names), status: artwork.status } : null,
  };
}

export async function saveSettings(actor: Actor, input: SigninSettingsInput): Promise<SigninSettings> {
  if (input.backgroundArtworkId) await approvedArtwork(input.backgroundArtworkId);
  const existing = await db.signinPageSettings.byId(SETTINGS_ID);
  const before = settingsOf(existing);
  const values = { ...input, updatedBy: actor.id, updatedAt: new Date().toISOString() };

  if (existing) await db.signinPageSettings.update(SETTINGS_ID, values);
  else await db.signinPageSettings.insert({ id: SETTINGS_ID, ...values });

  const changed = (Object.keys(input) as (keyof SigninSettingsInput)[]).filter((key) => input[key] !== before[key]);
  await recordAudit({
    actor,
    action: 'signin.settings_updated',
    entity: 'signin_page_settings',
    entityId: SETTINGS_ID,
    meta: {
      changed,
      before: Object.fromEntries(changed.map((key) => [key, before[key]])),
      after: Object.fromEntries(changed.map((key) => [key, input[key]])),
    },
  });
  return getSettings();
}
