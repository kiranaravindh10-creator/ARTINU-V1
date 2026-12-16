/**
 * Weekly photography themes.
 *
 * A theme is open while it is published and today falls between its dates.
 * Entries reference the photographer's existing approved photograph - nothing
 * is uploaded twice - and the ranking inside a theme is its appreciations.
 */
import {
  hasPermission,
  type CommunityThemeDetail,
  type CommunityThemeSummary,
  type ThemeInput,
  type ThemeSubmission,
} from '@artinu/shared';
import { db, type StoredUser, type ThemeRecord } from '@/database/db';
import { recordAudit } from '@/services/audit.service';
import { buildPosts, type Viewer } from '@/services/community.service';
import { notifyRole } from '@/services/notification.service';
import { badRequest, conflict, forbidden, isUniqueViolation, notFound } from '@/utils/errors';
import { now, uniqueSlug } from '@/utils/ids';
import { logger } from '@/utils/logger';

/** Entries one photographer may have in one theme. */
export const ENTRIES_PER_THEME = 3;

const today = () => new Date().toISOString().slice(0, 10);

export function themeIsActive(theme: ThemeRecord, on = today()): boolean {
  return (
    theme.status === 'published' &&
    (!theme.startsOn || theme.startsOn <= on) &&
    (!theme.endsOn || theme.endsOn >= on)
  );
}

function summarise(theme: ThemeRecord, submissions: number): CommunityThemeSummary {
  return {
    id: theme.id,
    slug: theme.slug,
    title: theme.title,
    description: theme.description,
    coverUrl: theme.coverUrl,
    startsOn: theme.startsOn,
    endsOn: theme.endsOn,
    status: theme.status,
    active: themeIsActive(theme),
    submissions,
  };
}

/** Open first, then upcoming by start date, then finished, newest first; drafts last. */
function themeOrder(a: CommunityThemeSummary, b: CommunityThemeSummary): number {
  const on = today();
  const rank = (theme: CommunityThemeSummary) =>
    theme.status === 'draft' ? 4 : theme.status === 'archived' ? 3 : theme.active ? 0 : theme.startsOn && theme.startsOn > on ? 1 : 2;
  return (
    rank(a) - rank(b) ||
    (rank(a) === 1 ? (a.startsOn ?? '').localeCompare(b.startsOn ?? '') : (b.endsOn ?? '').localeCompare(a.endsOn ?? '')) ||
    a.title.localeCompare(b.title)
  );
}

export async function listThemeSummaries(options: { includeUnpublished?: boolean } = {}): Promise<CommunityThemeSummary[]> {
  const [themes, submissions] = await Promise.all([db.communityThemes.find(), db.themeSubmissions.find()]);
  const counts = new Map<string, number>();
  for (const row of submissions) counts.set(row.themeId, (counts.get(row.themeId) ?? 0) + 1);
  return themes
    .filter((theme) => options.includeUnpublished || theme.status === 'published')
    .map((theme) => summarise(theme, counts.get(theme.id) ?? 0))
    .sort(themeOrder);
}

export async function themeDetail(slug: string, viewer: Viewer): Promise<CommunityThemeDetail> {
  const theme = await db.communityThemes.findOne({ slug });
  const canManage = hasPermission(viewer.user?.role, 'community.manage');
  if (!theme || (theme.status === 'draft' && !canManage)) throw notFound('That theme');

  const submissions = await db.themeSubmissions.find({ where: { themeId: theme.id } });
  const artworks = submissions.length
    ? await db.artworks.find({ where: { id: submissions.map((row) => row.artworkId), status: 'approved' } })
    : [];
  const posts = new Map((await buildPosts(artworks, viewer)).map((post) => [post.id, post]));
  const entries: ThemeSubmission[] = submissions
    .filter((row) => posts.has(row.artworkId))
    .map((row) => ({ id: row.id, themeId: row.themeId, note: row.note, createdAt: row.createdAt, post: posts.get(row.artworkId)! }))
    .sort((a, b) => b.post.appreciations - a.post.appreciations || b.createdAt.localeCompare(a.createdAt));

  return {
    ...summarise(theme, submissions.length),
    entries,
    mySubmissions: viewer.user
      ? submissions.filter((row) => row.userId === viewer.user!.id).map((row) => row.artworkId)
      : [],
  };
}

export async function submitToTheme(themeId: string, user: StoredUser, artworkId: string, note?: string | null) {
  if (user.role !== 'artist') throw forbidden('Only photographers can enter a theme.');
  const theme = await db.communityThemes.byId(themeId);
  if (!theme || theme.status === 'draft') throw notFound('That theme');
  if (!themeIsActive(theme)) throw conflict('This theme is not open for entries right now.');

  const artwork = await db.artworks.byId(artworkId);
  if (!artwork || artwork.artistId !== user.id) throw notFound('That photograph');
  if (artwork.status !== 'approved') throw conflict('Only a published photograph can be entered.');

  const mine = await db.themeSubmissions.count({ themeId, userId: user.id });
  if (mine >= ENTRIES_PER_THEME) {
    throw conflict(`You can enter up to ${ENTRIES_PER_THEME} photographs in one theme.`);
  }
  try {
    return await db.themeSubmissions.insert({
      themeId,
      artworkId,
      userId: user.id,
      note: note?.trim() || null,
      createdAt: now(),
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict('That photograph is already entered in this theme.');
    throw error;
  }
}

export async function withdrawSubmission(themeId: string, user: StoredUser, artworkId: string): Promise<void> {
  const entry = await db.themeSubmissions.findOne({ themeId, artworkId, userId: user.id });
  if (!entry) throw notFound('That entry');
  await db.themeSubmissions.remove(entry.id);
}

// ── Administration ──────────────────────────────────────────────────────────

function assertDates(startsOn?: string | null, endsOn?: string | null) {
  if (startsOn && endsOn && endsOn < startsOn) throw badRequest('The theme has to end on or after the day it starts.');
}

async function announce(theme: ThemeRecord) {
  if (!themeIsActive(theme)) return;
  try {
    await notifyRole('artist', {
      type: 'theme_published',
      title: `New theme: ${theme.title}`,
      body: theme.description?.trim() || 'A new photography theme is open for entries.',
      link: `/community/themes/${theme.slug}`,
    });
  } catch (error) {
    logger.warn('Could not announce a theme', error);
  }
}

export async function createTheme(input: ThemeInput): Promise<ThemeRecord> {
  assertDates(input.startsOn, input.endsOn);
  const taken = new Set((await db.communityThemes.find()).map((theme) => theme.slug));
  const at = now();
  const theme = await db.communityThemes.insert({
    slug: uniqueSlug(input.title, taken),
    title: input.title.trim(),
    description: input.description?.trim() || null,
    coverUrl: input.coverUrl ?? null,
    startsOn: input.startsOn ?? null,
    endsOn: input.endsOn ?? null,
    status: input.status,
    createdBy: null,
    createdAt: at,
    updatedAt: at,
  });
  await recordAudit({ action: 'community.theme_created', entity: 'community_theme', entityId: theme.id, meta: { title: theme.title, status: theme.status } });
  if (theme.status === 'published') await announce(theme);
  return theme;
}

export async function updateTheme(id: string, patch: Partial<ThemeInput>): Promise<ThemeRecord> {
  const theme = await db.communityThemes.byId(id);
  if (!theme) throw notFound('That theme');
  assertDates(patch.startsOn !== undefined ? patch.startsOn : theme.startsOn, patch.endsOn !== undefined ? patch.endsOn : theme.endsOn);
  const updated = await db.communityThemes.update(id, {
    ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
    ...(patch.description !== undefined ? { description: patch.description?.trim() || null } : {}),
    ...(patch.coverUrl !== undefined ? { coverUrl: patch.coverUrl ?? null } : {}),
    ...(patch.startsOn !== undefined ? { startsOn: patch.startsOn ?? null } : {}),
    ...(patch.endsOn !== undefined ? { endsOn: patch.endsOn ?? null } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    updatedAt: now(),
  });
  await recordAudit({ action: 'community.theme_updated', entity: 'community_theme', entityId: id, meta: { fields: Object.keys(patch) } });
  if (theme.status !== 'published' && updated.status === 'published') await announce(updated);
  return updated;
}

/** A theme with entries is archived instead - its entries are someone's work. */
export async function deleteTheme(id: string): Promise<{ deleted: boolean; archived: boolean }> {
  const theme = await db.communityThemes.byId(id);
  if (!theme) throw notFound('That theme');
  if ((await db.themeSubmissions.count({ themeId: id })) > 0) {
    await db.communityThemes.update(id, { status: 'archived', updatedAt: now() });
    await recordAudit({ action: 'community.theme_archived', entity: 'community_theme', entityId: id, meta: { title: theme.title } });
    return { deleted: false, archived: true };
  }
  await db.communityThemes.remove(id);
  await recordAudit({ action: 'community.theme_deleted', entity: 'community_theme', entityId: id, meta: { title: theme.title } });
  return { deleted: true, archived: false };
}
