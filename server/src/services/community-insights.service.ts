/**
 * Engagement figures: a photographer's own dashboard and the CEO's view of the
 * whole community.
 *
 * Every number is counted from rows at request time - appreciation, comment,
 * follow, visit and installation rows - so a figure can never be inflated
 * independently of what it counts. Nothing personal leaves this file beyond a
 * name and a profile slug.
 */
import { GALLERY_CATEGORIES, type ActivityItem, type CommunityInsights, type PhotographerInsights, type TrendPoint } from '@artinu/shared';
import { db, type StoredUser } from '@/database/db';
import { artistDirectory } from '@/services/community.service';

const DAY_MS = 86_400_000;
const isoDaysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Weekly counts, oldest first, each labelled with the Monday that starts it. */
function weeklyTrend(dates: string[], weeks: number): TrendPoint[] {
  const monday = new Date();
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const starts = Array.from({ length: weeks }, (_, index) => monday.getTime() - (weeks - 1 - index) * 7 * DAY_MS);
  const counts = new Array<number>(weeks).fill(0);
  for (const date of dates) {
    const time = Date.parse(date);
    if (Number.isNaN(time) || time < starts[0]!) continue;
    const index = Math.min(weeks - 1, Math.floor((time - starts[0]!) / (7 * DAY_MS)));
    counts[index]! += 1;
  }
  return starts.map((start, index) => {
    const day = new Date(start);
    return { label: `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`, value: counts[index]! };
  });
}

// ── A photographer's own dashboard ──────────────────────────────────────────

export async function photographerInsights(artist: StoredUser): Promise<PhotographerInsights> {
  const approved = await db.artworks.find({ where: { artistId: artist.id, status: 'approved' } });
  const ids = approved.map((artwork) => artwork.id);
  const [appreciations, comments, follows, visits, installations] = await Promise.all([
    ids.length ? db.artworkAppreciations.find({ where: { artworkId: ids } }) : Promise.resolve([]),
    ids.length ? db.artworkComments.find({ where: { artworkId: ids, status: 'visible' } }) : Promise.resolve([]),
    db.follows.find({ where: { artistId: artist.id } }),
    db.profileVisits.find({ where: { artistId: artist.id } }),
    ids.length ? db.locationInstallations.find({ where: { artworkId: ids, state: 'active' } }) : Promise.resolve([]),
  ]);
  const weekAgo = isoDaysAgo(7);
  const weekAgoDay = weekAgo.slice(0, 10);
  const byArtwork = new Map(approved.map((artwork) => [artwork.id, artwork]));
  const countBy = (rows: { artworkId: string }[]) => {
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.artworkId, (counts.get(row.artworkId) ?? 0) + 1);
    return counts;
  };
  const appreciationCounts = countBy(appreciations);
  const commentCounts = countBy(comments);

  // Who did it - names only, and only for people with accounts.
  const actorIds = [
    ...new Set([
      ...appreciations.flatMap((row) => (row.userId ? [row.userId] : [])),
      ...comments.map((row) => row.userId),
      ...follows.map((row) => row.userId),
    ]),
  ];
  const profiles = actorIds.length ? await db.profiles.find({ where: { userId: actorIds } }) : [];
  const nameOf = new Map(
    profiles.map((profile) => [profile.userId, (profile.displayName ?? '').trim() || (profile.fullName ?? '').trim() || 'A member']),
  );
  const avatarOf = new Map(profiles.map((profile) => [profile.userId, profile.avatarUrl ?? null]));
  const card = (artworkId: string) => {
    const artwork = byArtwork.get(artworkId);
    return artwork ? { id: artwork.id, title: artwork.title, thumbnailUrl: artwork.thumbnailUrl } : null;
  };

  // Signed-out appreciations are grouped per photograph per day, so they read as a count, not a list of strangers.
  const anonymous = new Map<string, { artworkId: string; at: string; count: number }>();
  for (const row of appreciations) {
    if (row.userId) continue;
    const key = `${row.artworkId}:${row.createdAt.slice(0, 10)}`;
    const entry = anonymous.get(key) ?? { artworkId: row.artworkId, at: row.createdAt, count: 0 };
    entry.count += 1;
    if (row.createdAt > entry.at) entry.at = row.createdAt;
    anonymous.set(key, entry);
  }
  const locationIds = [...new Set(installations.map((row) => row.locationId))];
  const locations = locationIds.length ? await db.locations.find({ where: { id: locationIds } }) : [];
  const locationById = new Map(locations.map((location) => [location.id, location]));

  const activity: ActivityItem[] = [
    ...appreciations
      .filter((row) => row.userId)
      .map((row) => ({
        id: `a-${row.id}`,
        kind: 'appreciation' as const,
        at: row.createdAt,
        text: `${nameOf.get(row.userId!) ?? 'A member'} appreciated “${byArtwork.get(row.artworkId)?.title ?? 'your photograph'}”`,
        link: `/community/p/${row.artworkId}`,
        actor: { name: nameOf.get(row.userId!) ?? 'A member', avatarUrl: avatarOf.get(row.userId!) ?? null },
        artwork: card(row.artworkId),
      })),
    ...[...anonymous.values()].map((entry) => ({
      id: `v-${entry.artworkId}-${entry.at}`,
      kind: 'appreciation' as const,
      at: entry.at,
      text: `${entry.count === 1 ? 'A visitor' : `${entry.count} visitors`} appreciated “${byArtwork.get(entry.artworkId)?.title ?? 'your photograph'}”`,
      link: `/community/p/${entry.artworkId}`,
      artwork: card(entry.artworkId),
    })),
    ...comments.map((row) => ({
      id: `c-${row.id}`,
      kind: 'comment' as const,
      at: row.createdAt,
      text: `${nameOf.get(row.userId) ?? 'A member'} commented: ${row.body.slice(0, 90)}`,
      link: `/community/p/${row.artworkId}`,
      actor: { name: nameOf.get(row.userId) ?? 'A member', avatarUrl: avatarOf.get(row.userId) ?? null },
      artwork: card(row.artworkId),
    })),
    ...follows.map((row) => ({
      id: `f-${row.id}`,
      kind: 'follow' as const,
      at: row.createdAt,
      text: `${nameOf.get(row.userId) ?? 'A member'} started following you`,
      link: null,
      actor: { name: nameOf.get(row.userId) ?? 'A member', avatarUrl: avatarOf.get(row.userId) ?? null },
    })),
    ...installations.map((row) => ({
      id: `i-${row.id}`,
      kind: 'installation' as const,
      at: row.updatedAt,
      text: `“${byArtwork.get(row.artworkId)?.title ?? 'Your photograph'}” is on display at ${locationById.get(row.locationId)?.name ?? 'an ARTINU space'}`,
      link: locationById.get(row.locationId) ? `/in-spaces/${locationById.get(row.locationId)!.slug}` : null,
      artwork: card(row.artworkId),
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 20);

  return {
    photographs: approved.length,
    views: approved.reduce((sum, artwork) => sum + (artwork.views ?? 0), 0),
    appreciations: appreciations.length,
    appreciationsThisWeek: appreciations.filter((row) => row.createdAt >= weekAgo).length,
    comments: comments.length,
    followers: follows.length,
    followersThisWeek: follows.filter((row) => row.createdAt >= weekAgo).length,
    profileVisits: visits.length,
    profileVisitsThisWeek: visits.filter((row) => row.visitedOn >= weekAgoDay).length,
    installations: installations.length,
    appreciationTrend: weeklyTrend(appreciations.map((row) => row.createdAt), 8),
    topPhotographs: [...approved]
      .sort(
        (a, b) =>
          (appreciationCounts.get(b.id) ?? 0) - (appreciationCounts.get(a.id) ?? 0) || (b.views ?? 0) - (a.views ?? 0),
      )
      .slice(0, 5)
      .map((artwork) => ({
        id: artwork.id,
        title: artwork.title,
        thumbnailUrl: artwork.thumbnailUrl,
        views: artwork.views ?? 0,
        appreciations: appreciationCounts.get(artwork.id) ?? 0,
        comments: commentCounts.get(artwork.id) ?? 0,
      })),
    recentActivity: activity,
  };
}

// ── The CEO's view ──────────────────────────────────────────────────────────

export async function communityInsights(days: number): Promise<CommunityInsights> {
  const since = isoDaysAgo(days);
  const weekAgo = isoDaysAgo(7);
  const [users, artworks, appreciations, comments, follows, locations, installations] = await Promise.all([
    db.users.find({ where: { role: 'artist' } }),
    db.artworks.find(),
    db.artworkAppreciations.find(),
    db.artworkComments.find({ where: { status: 'visible' } }),
    db.follows.find(),
    db.locations.find(),
    db.locationInstallations.find({ where: { state: 'active' } }),
  ]);
  const photographers = users.filter((user) => user.status !== 'banned');
  const photographerIds = new Set(photographers.map((user) => user.id));
  const uploaded = artworks.filter((artwork) => artwork.status !== 'deleted');
  const approved = uploaded.filter((artwork) => artwork.status === 'approved');
  const artistOf = new Map(artworks.map((artwork) => [artwork.id, artwork.artistId]));

  // Active: signed in, uploaded or took part in the window.
  const activeSince = (cutoff: string) => {
    const active = new Set<string>();
    for (const user of photographers) if (user.lastLoginAt && user.lastLoginAt >= cutoff) active.add(user.id);
    for (const artwork of uploaded) if (artwork.createdAt >= cutoff && photographerIds.has(artwork.artistId)) active.add(artwork.artistId);
    for (const row of comments) if (row.createdAt >= cutoff && photographerIds.has(row.userId)) active.add(row.userId);
    for (const row of appreciations) if (row.userId && row.createdAt >= cutoff && photographerIds.has(row.userId)) active.add(row.userId);
    return active;
  };

  const appreciationsPerArtwork = new Map<string, number>();
  for (const row of appreciations) appreciationsPerArtwork.set(row.artworkId, (appreciationsPerArtwork.get(row.artworkId) ?? 0) + 1);
  const topArtworks = approved
    .filter((artwork) => (appreciationsPerArtwork.get(artwork.id) ?? 0) > 0)
    .sort((a, b) => appreciationsPerArtwork.get(b.id)! - appreciationsPerArtwork.get(a.id)!)
    .slice(0, 8);

  // Most active in the window: uploads, appreciations received, comments written.
  const activity = new Map<string, { uploads: number; appreciationsReceived: number; comments: number }>();
  const bump = (id: string, field: 'uploads' | 'appreciationsReceived' | 'comments') => {
    if (!photographerIds.has(id)) return;
    const entry = activity.get(id) ?? { uploads: 0, appreciationsReceived: 0, comments: 0 };
    entry[field] += 1;
    activity.set(id, entry);
  };
  for (const artwork of uploaded) if (artwork.createdAt >= since) bump(artwork.artistId, 'uploads');
  for (const row of appreciations) if (row.createdAt >= since && artistOf.has(row.artworkId)) bump(artistOf.get(row.artworkId)!, 'appreciationsReceived');
  for (const row of comments) if (row.createdAt >= since) bump(row.userId, 'comments');
  const mostActiveIds = [...activity]
    .sort((a, b) => b[1].uploads * 3 + b[1].appreciationsReceived + b[1].comments * 2 - (a[1].uploads * 3 + a[1].appreciationsReceived + a[1].comments * 2))
    .slice(0, 8);
  const directory = await artistDirectory([
    ...new Set([...mostActiveIds.map(([id]) => id), ...topArtworks.map((artwork) => artwork.artistId)]),
  ]);

  const activeLocations = locations.filter((location) => location.status === 'active');
  const activeLocationIds = new Set(activeLocations.map((location) => location.id));
  const liveInstallations = installations.filter((row) => activeLocationIds.has(row.locationId));
  const coverage = new Map<string, { locations: number; installations: number }>();
  for (const location of activeLocations) {
    const entry = coverage.get(location.city) ?? { locations: 0, installations: 0 };
    entry.locations += 1;
    entry.installations += liveInstallations.filter((row) => row.locationId === location.id).length;
    coverage.set(location.city, entry);
  }
  const weeks = Math.min(26, Math.max(4, Math.ceil(days / 7)));

  return {
    days,
    totals: {
      photographers: photographers.length,
      activePhotographers: activeSince(since).size,
      newRegistrations: photographers.filter((user) => user.createdAt >= since).length,
      weeklyActivePhotographers: activeSince(weekAgo).size,
      photographsUploaded: uploaded.filter((artwork) => artwork.createdAt >= since).length,
      photographsApproved: approved.length,
      appreciations: appreciations.length,
      appreciationsInRange: appreciations.filter((row) => row.createdAt >= since).length,
      comments: comments.length,
      follows: follows.length,
      installations: liveInstallations.length,
      partnerLocations: activeLocations.length,
      cities: coverage.size,
    },
    registrationsTrend: weeklyTrend(photographers.map((user) => user.createdAt), weeks),
    uploadsTrend: weeklyTrend(uploaded.map((artwork) => artwork.createdAt), weeks),
    appreciationsTrend: weeklyTrend(appreciations.map((row) => row.createdAt), weeks),
    mostAppreciated: topArtworks.map((artwork) => ({
      id: artwork.id,
      title: artwork.title,
      thumbnailUrl: artwork.thumbnailUrl,
      artistName: directory.get(artwork.artistId)?.name ?? 'ARTINU photographer',
      appreciations: appreciationsPerArtwork.get(artwork.id)!,
    })),
    mostActive: mostActiveIds.flatMap(([id, counts]) => {
      const artist = directory.get(id);
      return artist ? [{ id, name: artist.name, slug: artist.slug, ...counts }] : [];
    }),
    coverage: [...coverage]
      .map(([city, entry]) => ({ city, ...entry }))
      .sort((a, b) => b.installations - a.installations || b.locations - a.locations),
    categoryMix: GALLERY_CATEGORIES.map((category) => ({
      category,
      count: approved.filter((artwork) => artwork.category === category).length,
    })).filter((entry) => entry.count > 0),
  };
}
