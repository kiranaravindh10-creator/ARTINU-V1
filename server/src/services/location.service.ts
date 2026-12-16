/**
 * Physical ARTINU locations, the photographs installed in them, and the two
 * public views of both: the Explore map and ARTINU in Spaces.
 *
 * An installation references the existing photograph row - the same record and
 * the same storage URL the gallery uses - so a photograph can hang in many
 * spaces and a space can hold many photographs without anything being copied.
 * Its history is the audit log (append-only since migration 017).
 *
 * Only `active` installations of `approved` photographs in `active` locations
 * are ever public. Drafts, removed work and anything unpublished stay inside
 * the Console.
 */
import {
  hasPermission,
  inBranchScope,
  type AdminInstallation,
  type AdminLocation,
  type Artwork,
  type BranchScope,
  type GalleryCategory,
  type InstallationCreateInput,
  type InstallationHistoryEntry,
  type InstallationUpdateInput,
  type InstalledArtwork,
  type LocationCategory,
  type LocationDetail,
  type LocationInput,
  type MapData,
  type MapPhoto,
  type PublicLocation,
  type SpaceInstallation,
} from '@artinu/shared';
import { db, type LocationInstallationRecord, type LocationRecord, type StoredUser } from '@/database/db';
import { recordAudit } from '@/services/audit.service';
import { branchForNewRecord, branchScopeOf } from '@/services/branch.service';
import { artistDirectory, indexAppreciations, viewerAppreciated, type Viewer } from '@/services/community.service';
import { notify } from '@/services/notification.service';
import { badRequest, conflict, forbidden, isUniqueViolation, notFound } from '@/utils/errors';
import { now, uniqueSlug } from '@/utils/ids';
import { logger } from '@/utils/logger';

const today = () => new Date().toISOString().slice(0, 10);

/** The map draws at most this many photographs; beyond it, filters narrow the view. */
const MAP_PHOTO_LIMIT = 2000;

// ── Shapes ──────────────────────────────────────────────────────────────────

function toPublicLocation(location: LocationRecord, stats?: { installations: number; photographers: number }): PublicLocation {
  return {
    id: location.id,
    slug: location.slug,
    name: location.name,
    category: location.category,
    addressLine1: location.addressLine1,
    addressLine2: location.addressLine2,
    city: location.city,
    state: location.state,
    pin: location.pin,
    country: location.country,
    latitude: Number(location.latitude),
    longitude: Number(location.longitude),
    logoUrl: location.logoUrl,
    coverUrl: location.coverUrl,
    photoUrls: location.photoUrls ?? [],
    description: location.description,
    phone: location.phone,
    websiteUrl: location.websiteUrl,
    mapsUrl: location.mapsUrl,
    installationCount: stats?.installations ?? 0,
    photographerCount: stats?.photographers ?? 0,
  };
}

function toInstalledArtwork(artwork: Artwork): InstalledArtwork {
  return {
    id: artwork.id,
    title: artwork.title,
    imageUrl: artwork.imageUrl,
    thumbnailUrl: artwork.thumbnailUrl,
    imageVariants: artwork.imageVariants ?? null,
    width: artwork.width,
    height: artwork.height,
    orientation: artwork.orientation,
    dominantColor: artwork.dominantColor,
    photoId: artwork.photoId ?? null,
  };
}

const locationSummary = (location: LocationRecord) => ({
  id: location.id,
  slug: location.slug,
  name: location.name,
  category: location.category,
  addressLine1: location.addressLine1,
  addressLine2: location.addressLine2,
  city: location.city,
  state: location.state,
  pin: location.pin,
  country: location.country,
});

/**
 * The public installations among `rows`: active, in an active location, of an
 * approved photograph whose photographer still has a profile.
 */
async function publicInstallations(rows: LocationInstallationRecord[], locations: Map<string, LocationRecord>): Promise<SpaceInstallation[]> {
  const live = rows.filter((row) => row.state === 'active' && locations.get(row.locationId)?.status === 'active');
  if (live.length === 0) return [];
  const artworks = await db.artworks.find({ where: { id: [...new Set(live.map((row) => row.artworkId))], status: 'approved' } });
  const artworkById = new Map(artworks.map((artwork) => [artwork.id, artwork]));
  const artists = await artistDirectory([...new Set(artworks.map((artwork) => artwork.artistId))]);
  return live.flatMap((row) => {
    const artwork = artworkById.get(row.artworkId);
    const artist = artwork ? artists.get(artwork.artistId) : undefined;
    if (!artwork || !artist) return [];
    return [
      {
        id: row.id,
        installedAt: row.installedAt,
        placement: row.placement,
        frameStyle: row.frameStyle,
        printSize: row.printSize ?? null,
        frameOrientation: row.frameOrientation ?? null,
        artwork: toInstalledArtwork(artwork),
        artist,
        location: locationSummary(locations.get(row.locationId)!),
      },
    ];
  });
}

function statsFor(installations: SpaceInstallation[]) {
  const stats = new Map<string, { installations: number; photographers: Set<string> }>();
  for (const item of installations) {
    const entry = stats.get(item.location.id) ?? { installations: 0, photographers: new Set<string>() };
    entry.installations += 1;
    entry.photographers.add(item.artist.id);
    stats.set(item.location.id, entry);
  }
  return (id: string) => {
    const entry = stats.get(id);
    return { installations: entry?.installations ?? 0, photographers: entry?.photographers.size ?? 0 };
  };
}

const newestInstalled = (a: SpaceInstallation, b: SpaceInstallation) =>
  (b.installedAt ?? '').localeCompare(a.installedAt ?? '') || a.artwork.title.localeCompare(b.artwork.title);

// ── Public ──────────────────────────────────────────────────────────────────

export async function mapData(query: { category?: GalleryCategory; q?: string }, viewer: Viewer): Promise<MapData> {
  const [artworks, locations, rows] = await Promise.all([
    db.artworks.find({
      where: { status: 'approved' },
      filter: (artwork) => artwork.latitude != null && artwork.longitude != null,
    }),
    db.locations.find({ where: { status: 'active' } }),
    db.locationInstallations.find({ where: { state: 'active' } }),
  ]);
  const needle = query.q?.toLowerCase();
  let pinned = query.category ? artworks.filter((artwork) => artwork.category === query.category) : artworks;
  const artists = await artistDirectory([...new Set(pinned.map((artwork) => artwork.artistId))]);
  if (needle) {
    pinned = pinned.filter((artwork) =>
      [artwork.title, artwork.location, artists.get(artwork.artistId)?.name]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle)),
    );
  }
  pinned = pinned.slice(0, MAP_PHOTO_LIMIT);
  const appreciations = await indexAppreciations(pinned.map((artwork) => artwork.id));

  const photos: MapPhoto[] = pinned.flatMap((artwork) => {
    const artist = artists.get(artwork.artistId);
    if (!artist) return [];
    const appreciationRows = appreciations.get(artwork.id);
    return [
      {
        id: artwork.id,
        title: artwork.title,
        thumbnailUrl: artwork.thumbnailUrl,
        imageUrl: artwork.imageUrl,
        imageVariants: artwork.imageVariants ?? null,
        latitude: Number(artwork.latitude),
        longitude: Number(artwork.longitude),
        location: artwork.location ?? null,
        category: artwork.category,
        appreciations: appreciationRows?.length ?? 0,
        appreciated: viewerAppreciated(appreciationRows, viewer),
        artist: { id: artist.id, slug: artist.slug, name: artist.name, avatarUrl: artist.avatarUrl },
      },
    ];
  });

  const locationById = new Map(locations.map((location) => [location.id, location]));
  const stats = statsFor(await publicInstallations(rows, locationById));
  const visibleLocations = needle
    ? locations.filter((location) =>
        [location.name, location.city, location.addressLine1, location.addressLine2]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(needle)),
      )
    : locations;
  return { photos, locations: visibleLocations.map((location) => toPublicLocation(location, stats(location.id))) };
}

export async function locationDetail(slug: string, viewer: Viewer): Promise<LocationDetail> {
  const location = await db.locations.findOne({ slug });
  const staff = hasPermission(viewer.user?.role, 'locations.manage');
  if (!location || (location.status !== 'active' && !staff)) throw notFound('That space');
  const rows = await db.locationInstallations.find({ where: { locationId: location.id, state: 'active' } });
  // Staff preview an inactive location as it would look once reactivated.
  const asActive = new Map([[location.id, { ...location, status: 'active' as const }]]);
  const installations = (await publicInstallations(rows, asActive)).sort(newestInstalled);
  const photographers = [...new Map(installations.map((item) => [item.artist.id, item.artist])).values()];
  return {
    ...toPublicLocation(location, { installations: installations.length, photographers: photographers.length }),
    installations,
    photographers,
  };
}

export async function inSpaces(query: { category?: LocationCategory; city?: string; artist?: string }) {
  const city = query.city?.toLowerCase();
  const locations = (await db.locations.find({ where: { status: 'active' } })).filter(
    (location) => (!query.category || location.category === query.category) && (!city || location.city.toLowerCase().includes(city)),
  );
  const locationById = new Map(locations.map((location) => [location.id, location]));
  const rows = locations.length
    ? await db.locationInstallations.find({ where: { locationId: locations.map((location) => location.id), state: 'active' } })
    : [];
  const installations = (await publicInstallations(rows, locationById))
    .filter((item) => !query.artist || item.artist.id === query.artist)
    .sort(newestInstalled);
  const stats = statsFor(installations);
  return {
    installations,
    locations: locations
      .map((location) => toPublicLocation(location, stats(location.id)))
      // For one photographer, only the spaces their work is in.
      .filter((location) => !query.artist || location.installationCount > 0)
      .sort((a, b) => b.installationCount - a.installationCount || a.name.localeCompare(b.name)),
  };
}

// ── Administration: locations ───────────────────────────────────────────────

/**
 * Changing a café's details takes locations.manage; hanging work in it takes
 * installations.manage, so the IT team can record framed prints without being
 * able to edit the café itself.
 */
type LocationAction = 'locations.manage' | 'installations.manage';

function canEdit(
  user: StoredUser,
  scope: BranchScope,
  location: Pick<LocationRecord, 'branch' | 'createdBy'>,
  action: LocationAction = 'locations.manage',
): boolean {
  if (!hasPermission(user.role, action)) return false;
  return scope.all || inBranchScope(scope, location.branch) || location.createdBy === user.id;
}

async function editableLocation(
  id: string,
  user: StoredUser,
  action: LocationAction = 'locations.manage',
): Promise<{ location: LocationRecord; scope: BranchScope }> {
  const location = await db.locations.byId(id);
  if (!location) throw notFound('That location');
  const scope = await branchScopeOf(user);
  if (!canEdit(user, scope, location, action)) {
    // Outside your branch reads as absent, the same rule orders and expenses use.
    if (!scope.all && !inBranchScope(scope, location.branch)) throw notFound('That location');
    throw forbidden('Your role cannot change this location.');
  }
  return { location, scope };
}

async function toAdminLocation(location: LocationRecord, user: StoredUser, scope: BranchScope, rows: LocationInstallationRecord[]): Promise<AdminLocation> {
  const mine = rows.filter((row) => row.locationId === location.id);
  const active = mine.filter((row) => row.state === 'active');
  const artworks = active.length ? await db.artworks.find({ where: { id: active.map((row) => row.artworkId) } }) : [];
  return {
    ...toPublicLocation(location, {
      installations: active.length,
      photographers: new Set(artworks.map((artwork) => artwork.artistId)).size,
    }),
    status: location.status,
    email: location.email,
    spaceId: location.spaceId,
    cafeId: location.cafeId,
    branch: location.branch,
    createdBy: location.createdBy,
    createdAt: location.createdAt,
    updatedAt: location.updatedAt,
    totalInstallations: mine.length,
    canEdit: canEdit(user, scope, location),
    canDelete: hasPermission(user.role, 'locations.delete') && mine.length === 0,
  };
}

export async function adminListLocations(user: StoredUser): Promise<AdminLocation[]> {
  const [locations, rows, scope] = await Promise.all([db.locations.find(), db.locationInstallations.find(), branchScopeOf(user)]);
  const visible = locations.filter((location) => scope.all || inBranchScope(scope, location.branch) || location.createdBy === user.id);
  const result = await Promise.all(visible.map((location) => toAdminLocation(location, user, scope, rows)));
  return result.sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active') || a.name.localeCompare(b.name));
}

export async function adminGetLocation(id: string, user: StoredUser): Promise<AdminLocation> {
  const location = await db.locations.byId(id);
  if (!location) throw notFound('That location');
  const scope = await branchScopeOf(user);
  if (!scope.all && !inBranchScope(scope, location.branch) && location.createdBy !== user.id) throw notFound('That location');
  return toAdminLocation(location, user, scope, await db.locationInstallations.find({ where: { locationId: id } }));
}

async function assertLinks(input: { spaceId?: string | null; cafeId?: string | null }) {
  if (input.spaceId && !(await db.spaces.byId(input.spaceId))) throw badRequest('That space record does not exist.');
  if (input.cafeId && !(await db.cafes.byId(input.cafeId))) throw badRequest('That collaboration card does not exist.');
}

const clean = (value: string | null | undefined) => (value?.trim() ? value.trim() : null);

export async function createLocation(input: LocationInput, user: StoredUser): Promise<AdminLocation> {
  const scope = await branchScopeOf(user);
  const branch = await branchForNewRecord(scope, input.branch);
  await assertLinks(input);
  const taken = new Set((await db.locations.find()).map((location) => location.slug));
  const at = now();
  let location: LocationRecord;
  try {
    location = await db.locations.insert({
      slug: uniqueSlug(input.name, taken),
      name: input.name.trim(),
      category: input.category,
      addressLine1: input.addressLine1.trim(),
      addressLine2: clean(input.addressLine2),
      city: input.city.trim(),
      state: clean(input.state),
      pin: clean(input.pin),
      country: input.country.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      logoUrl: clean(input.logoUrl),
      coverUrl: clean(input.coverUrl),
      photoUrls: input.photoUrls ?? [],
      description: clean(input.description),
      phone: clean(input.phone),
      email: clean(input.email),
      websiteUrl: clean(input.websiteUrl),
      mapsUrl: clean(input.mapsUrl),
      status: input.status,
      spaceId: input.spaceId ?? null,
      cafeId: input.cafeId ?? null,
      branch,
      createdBy: user.id,
      updatedBy: user.id,
      createdAt: at,
      updatedAt: at,
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict('A location with that name was just added. Try again.');
    throw error;
  }
  await recordAudit({ action: 'location.created', entity: 'location', entityId: location.id, meta: { name: location.name, city: location.city, branch } });
  return toAdminLocation(location, user, scope, []);
}

export async function updateLocation(id: string, patch: Partial<LocationInput>, user: StoredUser): Promise<AdminLocation> {
  const { location, scope } = await editableLocation(id, user);
  await assertLinks(patch);
  const branch = patch.branch !== undefined ? await branchForNewRecord(scope, patch.branch) : undefined;
  const textFields = ['addressLine2', 'state', 'pin', 'logoUrl', 'coverUrl', 'description', 'phone', 'email', 'websiteUrl', 'mapsUrl'] as const;
  const changes: Partial<LocationRecord> = {};
  if (patch.name !== undefined) changes.name = patch.name.trim();
  if (patch.category !== undefined) changes.category = patch.category;
  if (patch.addressLine1 !== undefined) changes.addressLine1 = patch.addressLine1.trim();
  if (patch.city !== undefined) changes.city = patch.city.trim();
  if (patch.country !== undefined) changes.country = patch.country.trim();
  if (patch.latitude !== undefined) changes.latitude = patch.latitude;
  if (patch.longitude !== undefined) changes.longitude = patch.longitude;
  if (patch.status !== undefined) changes.status = patch.status;
  if (patch.spaceId !== undefined) changes.spaceId = patch.spaceId ?? null;
  if (patch.cafeId !== undefined) changes.cafeId = patch.cafeId ?? null;
  if (patch.photoUrls !== undefined) changes.photoUrls = patch.photoUrls;
  for (const field of textFields) if (patch[field] !== undefined) changes[field] = clean(patch[field]);
  if (branch !== undefined) changes.branch = branch;

  const updated = await db.locations.update(location.id, { ...changes, updatedBy: user.id, updatedAt: now() });
  await recordAudit({ action: 'location.updated', entity: 'location', entityId: id, meta: { name: updated.name, fields: Object.keys(changes) } });
  return toAdminLocation(updated, user, scope, await db.locationInstallations.find({ where: { locationId: id } }));
}

/** Only a location that never held an installation; otherwise it is deactivated, keeping its history. */
export async function deleteLocation(id: string, user: StoredUser): Promise<void> {
  const { location } = await editableLocation(id, user);
  if (!hasPermission(user.role, 'locations.delete')) throw forbidden('Only the CEO can delete a location.');
  if ((await db.locationInstallations.count({ locationId: id })) > 0) {
    throw conflict('This location has installation history. Mark it inactive instead - its history stays intact.');
  }
  await db.locations.remove(location.id);
  await recordAudit({ action: 'location.deleted', entity: 'location', entityId: id, meta: { name: location.name, city: location.city } });
}

// ── Administration: installations ───────────────────────────────────────────

async function toAdminInstallations(rows: LocationInstallationRecord[]): Promise<AdminInstallation[]> {
  if (rows.length === 0) return [];
  const [artworks, locations] = await Promise.all([
    db.artworks.find({ where: { id: [...new Set(rows.map((row) => row.artworkId))] } }),
    db.locations.find({ where: { id: [...new Set(rows.map((row) => row.locationId))] } }),
  ]);
  const artworkById = new Map(artworks.map((artwork) => [artwork.id, artwork]));
  const locationById = new Map(locations.map((location) => [location.id, location]));
  const artists = await artistDirectory([...new Set(artworks.map((artwork) => artwork.artistId))]);
  return rows.flatMap((row) => {
    const artwork = artworkById.get(row.artworkId);
    const location = locationById.get(row.locationId);
    const artist = artwork ? artists.get(artwork.artistId) : undefined;
    if (!artwork || !location || !artist) return [];
    return [
      {
        id: row.id,
        state: row.state,
        installedAt: row.installedAt,
        removedAt: row.removedAt,
        placement: row.placement,
        frameStyle: row.frameStyle,
        printSize: row.printSize ?? null,
        frameOrientation: row.frameOrientation ?? null,
        notes: row.notes,
        orderId: row.orderId,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        artwork: { ...toInstalledArtwork(artwork), status: artwork.status },
        artist,
        location: { id: location.id, slug: location.slug, name: location.name, category: location.category, city: location.city, status: location.status },
      },
    ];
  });
}

export async function adminListInstallations(
  filters: { locationId?: string; state?: string; q?: string },
  user: StoredUser,
): Promise<AdminInstallation[]> {
  const scope = await branchScopeOf(user);
  const locations = (await db.locations.find()).filter(
    (location) => scope.all || inBranchScope(scope, location.branch) || location.createdBy === user.id,
  );
  const allowed = new Set(locations.map((location) => location.id));
  if (filters.locationId && !allowed.has(filters.locationId)) return [];
  const rows = (await db.locationInstallations.find({ orderBy: { field: 'updatedAt', direction: 'desc' } })).filter(
    (row) => allowed.has(row.locationId) && (!filters.locationId || row.locationId === filters.locationId) && (!filters.state || row.state === filters.state),
  );
  let list = await toAdminInstallations(rows);
  if (filters.q) {
    const needle = filters.q.toLowerCase();
    list = list.filter((item) =>
      [item.artwork.title, item.artwork.photoId, item.artist.name, item.location.name, item.location.city]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle)),
    );
  }
  return list;
}

async function notifyPublished(artwork: Artwork, location: LocationRecord) {
  try {
    await notify({
      userId: artwork.artistId,
      type: 'installation_published',
      title: `“${artwork.title}” is on display at ${location.name}`,
      body: `Your photograph has been installed at ${location.name}, ${location.city}. It now appears in ARTINU in Spaces.`,
      link: `/in-spaces/${location.slug}`,
    });
  } catch (error) {
    logger.warn('Could not notify an installation', error);
  }
}

export async function createInstallations(input: InstallationCreateInput, user: StoredUser) {
  const { location } = await editableLocation(input.locationId, user, 'installations.manage');
  if (location.status !== 'active') throw conflict('Reactivate this location before installing photographs in it.');
  if (input.orderId && !(await db.orders.byId(input.orderId))) throw badRequest('That order does not exist.');

  const ids = [...new Set(input.artworkIds)];
  const artworks = await db.artworks.find({ where: { id: ids } });
  const byId = new Map(artworks.map((artwork) => [artwork.id, artwork]));
  const created: LocationInstallationRecord[] = [];
  const skipped: { artworkId: string; reason: string }[] = [];
  const at = now();

  for (const artworkId of ids) {
    const artwork = byId.get(artworkId);
    if (!artwork) {
      skipped.push({ artworkId, reason: 'That photograph no longer exists.' });
      continue;
    }
    if (artwork.status !== 'approved') {
      skipped.push({ artworkId, reason: `“${artwork.title}” is not published in the gallery.` });
      continue;
    }
    try {
      const row = await db.locationInstallations.insert({
        locationId: location.id,
        artworkId,
        state: input.publish ? 'active' : 'draft',
        installedAt: input.installedAt ?? (input.publish ? today() : null),
        removedAt: null,
        placement: clean(input.placement),
        frameStyle: clean(input.frameStyle),
        // Only when chosen, so saving works on a database without 022.
        ...(input.printSize ? { printSize: input.printSize } : {}),
        ...(input.frameOrientation ? { frameOrientation: input.frameOrientation } : {}),
        notes: clean(input.notes),
        orderId: input.orderId ?? null,
        createdBy: user.id,
        updatedBy: user.id,
        createdAt: at,
        updatedAt: at,
      });
      created.push(row);
      await recordAudit({
        action: input.publish ? 'installation.published' : 'installation.drafted',
        entity: 'location_installation',
        entityId: row.id,
        meta: { locationId: location.id, locationName: location.name, artworkId, artworkTitle: artwork.title },
      });
      if (input.publish) await notifyPublished(artwork, location);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      skipped.push({ artworkId, reason: `“${artwork.title}” is already in ${location.name}.` });
    }
  }
  return { created: await toAdminInstallations(created), skipped };
}

const describe = (field: string, from: unknown, to: unknown) => `${field}: ${from ?? '—'} → ${to ?? '—'}`;

export async function updateInstallation(id: string, patch: InstallationUpdateInput, user: StoredUser): Promise<AdminInstallation> {
  const row = await db.locationInstallations.byId(id);
  if (!row) throw notFound('That installation');
  const { location } = await editableLocation(row.locationId, user, 'installations.manage');

  let target = location;
  if (patch.locationId && patch.locationId !== row.locationId) {
    target = (await editableLocation(patch.locationId, user, 'installations.manage')).location;
    if (target.status !== 'active') throw conflict('Reactivate that location before moving photographs into it.');
  }
  let artwork = await db.artworks.byId(patch.artworkId ?? row.artworkId);
  if (!artwork) throw notFound('That photograph');
  if (patch.artworkId && patch.artworkId !== row.artworkId && artwork.status !== 'approved') {
    throw conflict(`“${artwork.title}” is not published in the gallery.`);
  }
  if (patch.orderId && !(await db.orders.byId(patch.orderId))) throw badRequest('That order does not exist.');

  const state = patch.state ?? row.state;
  if (state === 'active' && artwork.status !== 'approved') throw conflict('Only a published photograph can be on display.');
  const changes: Partial<LocationInstallationRecord> = {};
  if (target.id !== row.locationId) changes.locationId = target.id;
  if (artwork.id !== row.artworkId) changes.artworkId = artwork.id;
  if (patch.placement !== undefined) changes.placement = clean(patch.placement);
  if (patch.frameStyle !== undefined) changes.frameStyle = clean(patch.frameStyle);
  if (patch.printSize !== undefined) changes.printSize = patch.printSize;
  if (patch.frameOrientation !== undefined) changes.frameOrientation = patch.frameOrientation;
  if (patch.notes !== undefined) changes.notes = clean(patch.notes);
  if (patch.orderId !== undefined) changes.orderId = patch.orderId;
  if (patch.installedAt !== undefined) changes.installedAt = patch.installedAt;
  if (patch.removedAt !== undefined) changes.removedAt = patch.removedAt;
  if (state !== row.state) {
    changes.state = state;
    if (state === 'active') {
      changes.installedAt = patch.installedAt ?? (row.state === 'removed' || !row.installedAt ? today() : row.installedAt);
      changes.removedAt = null;
    }
    if (state === 'removed') changes.removedAt = patch.removedAt ?? today();
  }
  const installedAt = changes.installedAt !== undefined ? changes.installedAt : row.installedAt;
  const removedAt = changes.removedAt !== undefined ? changes.removedAt : row.removedAt;
  if (installedAt && removedAt && removedAt < installedAt) throw badRequest('It cannot be removed before it was installed.');

  let updated: LocationInstallationRecord;
  try {
    updated = await db.locationInstallations.update(row.id, { ...changes, updatedBy: user.id, updatedAt: now() });
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict(`“${artwork.title}” is already in ${target.name}.`);
    throw error;
  }

  const action =
    changes.state === 'active' ? 'installation.published'
    : changes.state === 'removed' ? 'installation.removed'
    : changes.locationId ? 'installation.moved'
    : changes.artworkId ? 'installation.photo_changed'
    : 'installation.updated';
  const original = await db.artworks.byId(row.artworkId);
  await recordAudit({
    action,
    entity: 'location_installation',
    entityId: row.id,
    meta: {
      locationId: target.id,
      locationName: target.name,
      artworkId: artwork.id,
      artworkTitle: artwork.title,
      changes: Object.keys(changes).map((field) =>
        field === 'locationId'
          ? describe('location', location.name, target.name)
          : field === 'artworkId'
            ? describe('photograph', original?.title, artwork!.title)
            : describe(field, (row as unknown as Record<string, unknown>)[field], (changes as Record<string, unknown>)[field]),
      ),
    },
  });
  if (changes.state === 'active' || (updated.state === 'active' && (changes.locationId || changes.artworkId))) {
    await notifyPublished(artwork, target);
  }
  const [item] = await toAdminInstallations([updated]);
  return item!;
}

/** A draft was never public, so it may simply go; anything published is removed instead. */
export async function deleteInstallation(id: string, user: StoredUser): Promise<void> {
  const row = await db.locationInstallations.byId(id);
  if (!row) throw notFound('That installation');
  await editableLocation(row.locationId, user, 'installations.manage');
  if (row.state !== 'draft') throw conflict('Only a draft can be deleted. Mark a published installation as removed instead.');
  await db.locationInstallations.remove(row.id);
  await recordAudit({ action: 'installation.draft_deleted', entity: 'location_installation', entityId: id, meta: { locationId: row.locationId, artworkId: row.artworkId } });
}

export async function installationHistory(id: string, user: StoredUser): Promise<InstallationHistoryEntry[]> {
  const row = await db.locationInstallations.byId(id);
  if (!row) throw notFound('That installation');
  await editableLocation(row.locationId, user, 'installations.manage');
  const entries = await db.auditLogs.find({
    where: { entity: 'location_installation', entityId: id },
    orderBy: { field: 'createdAt', direction: 'desc' },
  });
  const labels: Record<string, string> = {
    'installation.published': 'Published - on display',
    'installation.drafted': 'Saved as a draft',
    'installation.removed': 'Removed from display',
    'installation.moved': 'Moved to another location',
    'installation.photo_changed': 'Photograph changed',
    'installation.updated': 'Details updated',
  };
  return entries.map((entry) => {
    const meta = (entry.meta ?? {}) as { locationName?: string; artworkTitle?: string; changes?: string[] };
    const detail = meta.changes?.length ? meta.changes.join('; ') : [meta.artworkTitle, meta.locationName].filter(Boolean).join(' at ');
    return {
      id: entry.id,
      action: entry.action,
      actorEmail: entry.actorEmail ?? null,
      createdAt: entry.createdAt,
      summary: `${labels[entry.action] ?? entry.action}${detail ? ` - ${detail}` : ''}`,
    };
  });
}

/** Locations (any status) the user may install into, for the Console pickers. */
export async function installableLocations(user: StoredUser) {
  const scope = await branchScopeOf(user);
  return (await adminListLocations(user)).filter((location) => canEdit(user, scope, location, 'installations.manage'));
}
