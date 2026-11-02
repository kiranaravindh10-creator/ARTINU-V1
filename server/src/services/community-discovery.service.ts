/**
 * Photographer discovery and the community's right-hand column.
 *
 * Every card is assembled from rows - approved photographs, follow rows,
 * appreciation rows - read once per request for the whole set. Nothing here
 * invents a photographer or a number: an empty group is left empty.
 */
import {
  DISCOVERY_GROUPS,
  DISCOVERY_GROUP_CATEGORY,
  DISCOVERY_GROUP_LABELS,
  GALLERY_CATEGORIES,
  GALLERY_CATEGORY_LABELS,
  NEW_PHOTOGRAPHER_DAYS,
  type AnnouncementAudience,
  type Artwork,
  type CategoryTrend,
  type CommunityAnnouncement,
  type CommunityPhotographer,
  type CommunitySidebar,
  type DiscoveryGroup,
  type DiscoveryQuery,
  type GalleryCategory,
  type Paginated,
  type Role,
} from '@artinu/shared';
import { db } from '@/database/db';
import { paginate } from '@/database/table';
import { buildPosts, indexAppreciations, type Viewer } from '@/services/community.service';
import { listThemeSummaries } from '@/services/community-themes.service';
import { featuredArtistIds, listFeaturedArtists } from '@/services/featured-artists.service';
import { artistSlug } from '@/services/user.service';

const DAY_MS = 86_400_000;
const BENGALURU = /bengaluru|bangalore/i;

interface Directory {
  cards: CommunityPhotographer[];
  /** Approved photographs per photographer, newest first. */
  workByArtist: Map<string, Artwork[]>;
  appreciationsByArtwork: Map<string, number>;
}

/** Every photographer with published work, as cards for this viewer. */
async function loadDirectory(viewer: Viewer): Promise<Directory> {
  const [users, profiles, artworks, follows, curated] = await Promise.all([
    db.users.find({ where: { role: 'artist' } }),
    db.profiles.find(),
    db.artworks.find({ where: { status: 'approved' } }),
    db.follows.find(),
    featuredArtistIds(),
  ]);
  const appreciationRows = await indexAppreciations(artworks.map((artwork) => artwork.id));
  const appreciationsByArtwork = new Map([...appreciationRows].map(([id, rows]) => [id, rows.length]));
  const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]));
  const curatedSet = new Set(curated);

  const workByArtist = new Map<string, Artwork[]>();
  for (const artwork of artworks) {
    const bucket = workByArtist.get(artwork.artistId) ?? [];
    bucket.push(artwork);
    workByArtist.set(artwork.artistId, bucket);
  }
  for (const bucket of workByArtist.values()) bucket.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const followers = new Map<string, number>();
  const followed = new Set<string>();
  for (const follow of follows) {
    followers.set(follow.artistId, (followers.get(follow.artistId) ?? 0) + 1);
    if (viewer.user && follow.userId === viewer.user.id) followed.add(follow.artistId);
  }

  const cards: CommunityPhotographer[] = [];
  for (const user of users) {
    if (user.status === 'suspended' || user.status === 'banned') continue;
    const profile = profileByUser.get(user.id);
    const work = workByArtist.get(user.id) ?? [];
    if (!profile || work.length === 0) continue;

    const byCategory = new Map<GalleryCategory, number>();
    for (const artwork of work) byCategory.set(artwork.category, (byCategory.get(artwork.category) ?? 0) + 1);
    const specialisation = [...byCategory].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const appreciations = work.reduce((sum, artwork) => sum + (appreciationsByArtwork.get(artwork.id) ?? 0), 0);
    const previews = [...work]
      .sort((a, b) => (appreciationsByArtwork.get(b.id) ?? 0) - (appreciationsByArtwork.get(a.id) ?? 0) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3)
      .map((artwork) => ({
        id: artwork.id,
        title: artwork.title,
        thumbnailUrl: artwork.thumbnailUrl,
        imageVariants: artwork.imageVariants ?? null,
        dominantColor: artwork.dominantColor,
      }));

    cards.push({
      id: user.id,
      slug: artistSlug(profile, user.id),
      name: (profile.displayName ?? '').trim() || (profile.fullName ?? '').trim() || 'ARTINU photographer',
      avatarUrl: profile.avatarUrl ?? null,
      coverUrl: profile.coverUrl ?? work[0]?.imageUrl ?? null,
      city: profile.city ?? null,
      country: profile.country ?? null,
      bio: profile.bio ?? null,
      genres: profile.genres ?? [],
      specialisation,
      photographerCode: profile.photographerCode ?? null,
      featured: curatedSet.has(user.id) || work.some((artwork) => artwork.featured),
      photoCount: work.length,
      followers: followers.get(user.id) ?? 0,
      appreciations,
      following: followed.has(user.id),
      joinedAt: user.createdAt,
      previews,
    });
  }
  return { cards, workByArtist, appreciationsByArtwork };
}

/** Shoots this category: files work under it or lists it as a genre. */
function shoots(card: CommunityPhotographer, category: GalleryCategory, work: Artwork[]): boolean {
  const label = GALLERY_CATEGORY_LABELS[category].toLowerCase();
  return (
    card.specialisation === category ||
    work.some((artwork) => artwork.category === category) ||
    card.genres.some((genre) => genre.toLowerCase() === category || genre.toLowerCase() === label)
  );
}

function inGroup(card: CommunityPhotographer, group: DiscoveryGroup, work: Artwork[]): boolean {
  switch (group) {
    case 'around_bengaluru':
      return BENGALURU.test(card.city ?? '');
    case 'new':
      return Date.now() - Date.parse(card.joinedAt) <= NEW_PHOTOGRAPHER_DAYS * DAY_MS;
    case 'featured':
      return card.featured;
    default:
      return shoots(card, DISCOVERY_GROUP_CATEGORY[group]!, work);
  }
}

const standing = (card: CommunityPhotographer) =>
  card.followers * 2 + card.appreciations + card.photoCount * 0.5 + (card.featured ? 3 : 0);

export async function discoverPhotographers(
  query: DiscoveryQuery,
  viewer: Viewer,
): Promise<Paginated<CommunityPhotographer>> {
  const { cards, workByArtist } = await loadDirectory(viewer);
  let list = cards.filter((card) => card.id !== viewer.user?.id);
  if (query.group) list = list.filter((card) => inGroup(card, query.group!, workByArtist.get(card.id) ?? []));
  if (query.category) list = list.filter((card) => shoots(card, query.category!, workByArtist.get(card.id) ?? []));
  if (query.city) {
    const city = query.city.toLowerCase();
    list = list.filter((card) => (card.city ?? '').toLowerCase().includes(city) || (city.startsWith('bang') && BENGALURU.test(card.city ?? '')));
  }
  if (query.q) {
    const needle = query.q.toLowerCase();
    list = list.filter((card) =>
      [card.name, card.city, card.country, card.bio, card.photographerCode, ...card.genres]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle)),
    );
  }
  list.sort(
    query.group === 'new'
      ? (a, b) => b.joinedAt.localeCompare(a.joinedAt)
      : (a, b) => standing(b) - standing(a) || a.name.localeCompare(b.name),
  );
  return paginate(list, query.page, query.pageSize);
}

/** The recommendation shelves on Discover: each non-empty group, best first. */
export async function discoveryGroups(viewer: Viewer, perGroup = 8) {
  const { cards, workByArtist } = await loadDirectory(viewer);
  const others = cards.filter((card) => card.id !== viewer.user?.id);
  return DISCOVERY_GROUPS.map((group) => {
    const members = others
      .filter((card) => inGroup(card, group, workByArtist.get(card.id) ?? []))
      .sort(group === 'new' ? (a, b) => b.joinedAt.localeCompare(a.joinedAt) : (a, b) => standing(b) - standing(a));
    return { group, label: DISCOVERY_GROUP_LABELS[group], total: members.length, photographers: members.slice(0, perGroup) };
  }).filter((shelf) => shelf.total > 0);
}

// ── Sidebar ─────────────────────────────────────────────────────────────────

/** Weeks since the Unix epoch, so every visitor sees the same spotlight all week. */
const weekNumber = () => Math.floor(Date.now() / (7 * DAY_MS));

function audienceIncludes(audience: string, role: Role): boolean {
  if (audience === 'everyone' || audience === role) return true;
  if (audience === 'all_customers') return role === 'space_owner' || role === 'guest';
  if (audience === 'all_internal') return ['ceo', 'manager', 'accounts', 'operations', 'it_team'].includes(role);
  return false;
}

async function announcementsFor(viewer: Viewer, limit = 3): Promise<CommunityAnnouncement[]> {
  if (!viewer.user) return [];
  const role = viewer.user.role;
  const entries = await db.auditLogs.find({
    where: { action: 'announcement.sent' },
    orderBy: { field: 'createdAt', direction: 'desc' },
    limit: 40,
  });
  return entries
    .filter((entry) => audienceIncludes(String((entry.meta as { audience?: AnnouncementAudience })?.audience ?? ''), role))
    .slice(0, limit)
    .map((entry) => {
      const meta = entry.meta as { title?: string; body?: string };
      return { id: entry.id, title: meta.title ?? 'ARTINU announcement', body: meta.body ?? '', sentAt: entry.createdAt };
    });
}

async function trendingCategories(artworks: Artwork[]): Promise<CategoryTrend[]> {
  const since = new Date(Date.now() - 7 * DAY_MS).toISOString();
  const categoryOf = new Map(artworks.map((artwork) => [artwork.id, artwork.category]));
  const recent = artworks.length
    ? await db.artworkAppreciations.find({
        where: { artworkId: artworks.map((artwork) => artwork.id) },
        filter: (row) => row.createdAt >= since,
      })
    : [];
  const counts = new Map<GalleryCategory, number>();
  for (const row of recent) {
    const category = categoryOf.get(row.artworkId);
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  // Nothing appreciated this week: fall back to what the gallery holds, said as such.
  if (counts.size === 0) for (const artwork of artworks) counts.set(artwork.category, (counts.get(artwork.category) ?? 0) + 1);
  return GALLERY_CATEGORIES.filter((category) => counts.has(category))
    .map((category) => ({ category, label: GALLERY_CATEGORY_LABELS[category], count: counts.get(category)! }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
}

export async function sidebar(viewer: Viewer): Promise<CommunitySidebar> {
  const [{ cards, workByArtist }, curatedEntries, themes] = await Promise.all([
    loadDirectory(viewer),
    listFeaturedArtists(),
    listThemeSummaries(),
  ]);
  const others = cards.filter((card) => card.id !== viewer.user?.id);
  const byId = new Map(cards.map((card) => [card.id, card]));

  const curated = curatedEntries.map((entry) => ({ entry, card: byId.get(entry.artistId) })).filter((pair) => pair.card);
  let spotlight: CommunitySidebar['spotlight'] = null;
  if (curated.length > 0) {
    const { entry, card } = curated[weekNumber() % curated.length]!;
    spotlight = { ...card!, introduction: entry.note?.trim() || card!.bio?.trim() || null };
  } else {
    const best = [...cards].sort((a, b) => b.appreciations - a.appreciations)[0];
    if (best && best.appreciations > 0) spotlight = { ...best, introduction: best.bio?.trim() || null };
  }

  const featuredPhotographers = (curated.length ? curated.map((pair) => pair.card!) : others.filter((card) => card.featured)).slice(0, 4);
  const newArtists = others
    .filter((card) => Date.now() - Date.parse(card.joinedAt) <= NEW_PHOTOGRAPHER_DAYS * DAY_MS)
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
    .slice(0, 4);

  // Recommended: photographers you don't follow, nearest to what you appreciate.
  const affinity = new Map<GalleryCategory, number>();
  if (viewer.user) {
    const mine = await db.artworkAppreciations.find({ where: { userId: viewer.user.id } });
    const liked = new Set(mine.map((row) => row.artworkId));
    for (const work of workByArtist.values()) {
      for (const artwork of work) if (liked.has(artwork.id)) affinity.set(artwork.category, (affinity.get(artwork.category) ?? 0) + 1);
    }
  }
  const shown = new Set([...featuredPhotographers, ...newArtists].map((card) => card.id));
  const recommended = others
    .filter((card) => !card.following && !shown.has(card.id))
    .map((card) => ({ card, score: standing(card) + (card.specialisation ? (affinity.get(card.specialisation) ?? 0) * 4 : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((pair) => pair.card);

  const approved = [...workByArtist.values()].flat();
  const featuredArtworks = approved.filter((artwork) => artwork.featured).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);

  return {
    spotlight,
    featuredPhotographers,
    newArtists,
    recommended,
    trendingCategories: await trendingCategories(approved),
    themes: themes.filter((theme) => theme.status === 'published').slice(0, 3),
    featuredPhotographs: await buildPosts(featuredArtworks, viewer),
    announcements: await announcementsFor(viewer),
  };
}
