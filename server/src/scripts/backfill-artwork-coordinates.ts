/**
 * Pins existing photographs on the Explore map from the location they already
 * name - run after database/migrations/020_community_spaces.sql.
 *
 *   npm run backfill:coordinates --workspace server              (dry run: prints the plan)
 *   npm run backfill:coordinates --workspace server -- --execute (writes it)
 *
 * Only approved photographs with a location and no pin are considered, and a
 * photograph is pinned only when the lookup finds the place; anything it cannot
 * find is listed and left off the map rather than placed somewhere approximate.
 * Photographers can always move or remove a pin from their Studio. Geocoding
 * uses GEOCODE_PROVIDER (Photon by default), one request a second.
 *
 * Against production this writes to live data: run it only with explicit
 * authorisation, and with READ_ONLY_MODE=false for that one run.
 */
import { db, flushPersistedStore } from '@/database/db';
import { searchPlaces } from '@/services/geocode.service';
import { now } from '@/utils/ids';

const execute = process.argv.includes('--execute');
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const candidates = await db.artworks.find({
    where: { status: 'approved' },
    filter: (artwork) => Boolean(artwork.location?.trim()) && (artwork.latitude == null || artwork.longitude == null),
  });
  console.log(`${candidates.length} published photographs name a location but have no pin.${execute ? '' : ' Dry run - nothing is written.'}`);

  // One lookup per distinct place, not per photograph.
  const places = new Map<string, { latitude: number; longitude: number; label: string } | null>();
  for (const name of new Set(candidates.map((artwork) => artwork.location!.trim()))) {
    const [found] = await searchPlaces(name, 1);
    places.set(name, found ?? null);
    console.log(`  ${found ? 'found ' : 'MISSED'} ${name}${found ? ` → ${found.label} (${found.latitude.toFixed(4)}, ${found.longitude.toFixed(4)})` : ''}`);
    await wait(1100);
  }

  let pinned = 0;
  for (const artwork of candidates) {
    const place = places.get(artwork.location!.trim());
    if (!place) continue;
    pinned += 1;
    if (execute) {
      await db.artworks.update(artwork.id, { latitude: place.latitude, longitude: place.longitude, updatedAt: now() });
    }
  }
  const missed = [...places.values()].filter((place) => !place).length;
  console.log(`${execute ? 'Pinned' : 'Would pin'} ${pinned} photographs; ${missed} place names were not found and stay off the map.`);
  flushPersistedStore();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
