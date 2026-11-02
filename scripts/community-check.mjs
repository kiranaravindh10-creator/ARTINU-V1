/**
 * ARTINU community checks: the feed, APPRECIATE (signed out and in), comments,
 * discovery and follows, the Explore map, locations and installations (ARTINU
 * in Spaces), weekly themes, insights - and who may do what.
 *
 *   cd server && DATA_DRIVER=memory MEMORY_PERSIST=false SEED_DEMO_DATA=true \
 *     STORAGE_DRIVER=local GEOCODE_PROVIDER=none READ_ONLY_MODE=false \
 *     SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= PORT=4310 npx tsx src/index.ts
 *   node scripts/community-check.mjs 4310
 *
 * Point it at a THROWAWAY instance with the demo seed: it appreciates,
 * comments, follows, creates locations, installations and themes, and changes
 * finance settings. The per-network cap is daily, so run it against a fresh
 * instance each time. It refuses to run against anything that reports a
 * Supabase data driver. Exits non-zero if any check fails.
 */
import { randomUUID } from 'node:crypto';

const BASE = `http://localhost:${process.argv[2] ?? 4310}/api`;
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function call(path, { method = 'GET', token, body, visitor } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(visitor ? { 'x-artinu-visitor': visitor } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
}

const section = (title) => console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 60 - title.length))}`);
const visitor = () => randomUUID();
/** Makes text unique per run, so the suite can run twice against one instance. */
const RUN = Date.now().toString(36);

// ── Safety: demo data only ───────────────────────────────────────────────────
const health = await call('/health');
if (health.body?.drivers?.data !== 'memory') {
  console.error(`Refusing to run: the API reports data driver "${health.body?.drivers?.data}". Use an in-memory instance.`);
  process.exit(2);
}

const ACCOUNTS = {
  ceo: ['ceo@artinu.in', 'ARTINU@CEO2026'],
  manager: ['manager@artinu.in', 'ARTINU@Mgr2026'],
  operations: ['fieldops@artinu.in', 'ARTINU@Ops2026'],
  artist: ['photographer.demo@artinu.in', 'ARTINU@Photo2026'],
  owner: ['1853552.vibhukrishnas@gmail.com', 'ARTINU@Space2026'],
  owner2: ['restaurant.demo@artinu.in', 'ARTINU@Rest2026'],
};
async function signIn(key) {
  const [email, password] = ACCOUNTS[key];
  const res = await call('/auth/sign-in', { method: 'POST', body: { email, password } });
  if (res.status !== 200) throw new Error(`sign-in failed for ${key}: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.accessToken, id: res.body.user.id, role: res.body.user.role };
}
const ceo = await signIn('ceo');
const manager = await signIn('manager');
const ops = await signIn('operations');
const artist = await signIn('artist');
const owner = await signIn('owner');
const owner2 = await signIn('owner2');

const notificationsOf = async (who) => {
  const res = await call('/notifications', { token: who.token });
  return Array.isArray(res.body) ? res.body : res.body?.items ?? [];
};

// Photographs to work with.
const latest = (await call('/community/feed?tab=latest&pageSize=30')).body.items;
const mine = (await call('/artworks/mine', { token: artist.token })).body;
const myItems = Array.isArray(mine) ? mine : mine?.items ?? [];
const myApproved = myItems.filter((artwork) => artwork.status === 'approved');
const myPrivate = myItems.find((artwork) => artwork.status !== 'approved' && artwork.status !== 'deleted');

// ── Feed ─────────────────────────────────────────────────────────────────────
section('Feed');
const forYou = await call('/community/feed?tab=for_you&pageSize=12');
check('The feed opens signed out', forYou.status === 200 && forYou.body.items.length > 0, `${forYou.body.total} photographs`);
const first = forYou.body.items[0];
check(
  'Each post carries image, photographer, caption, location, category and counts',
  first && first.imageUrl && first.artist?.name && first.artist?.slug && 'caption' in first && 'location' in first && first.category &&
    typeof first.appreciations === 'number' && typeof first.comments === 'number' && typeof first.views === 'number',
);
const sortedDesc = latest.every((post, index) => index === 0 || latest[index - 1].createdAt >= post.createdAt);
check('Latest is newest first', sortedDesc);
const featured = await call('/community/feed?tab=featured&pageSize=30');
check('Featured shows only featured photographs', featured.status === 200 && featured.body.items.every((post) => post.featured), `${featured.body.total}`);
const followingAnon = await call('/community/feed?tab=following');
check('Following asks a visitor to sign in', followingAnon.body.needsSignIn === true && followingAnon.body.items.length === 0);
const followedIds = new Set((await call(`/users/following/${owner.id}`, { token: owner.token })).body?.map?.((artistRow) => artistRow.id) ?? []);
const followingFeed = await call('/community/feed?tab=following&pageSize=30', { token: owner.token });
check(
  'Following shows only photographers you follow',
  followingFeed.status === 200 && followingFeed.body.items.length > 0 &&
    (followedIds.size === 0 || followingFeed.body.items.every((post) => followedIds.has(post.artist.id))),
  `${followingFeed.body.total} photographs from ${followedIds.size} followed`,
);
const nearbyAnon = await call('/community/feed?tab=nearby');
check('Nearby asks for a position when it has none', nearbyAnon.body.needsLocation === true);
const nearby = await call('/community/feed?tab=nearby&lat=12.9716&lng=77.5946&radiusKm=40&pageSize=30');
const distances = nearby.body.items.map((post) => post.distanceKm);
check(
  'Nearby sorts by distance and stays inside the radius',
  nearby.body.items.length > 0 && distances.every((km, index) => km <= 40 && (index === 0 || distances[index - 1] <= km)),
  distances.slice(0, 5).join(', '),
);
const street = await call('/community/feed?tab=latest&category=street&pageSize=30');
check('A category filter keeps only that category', street.body.items.length > 0 && street.body.items.every((post) => post.category === 'street'));
const detailBefore = (await call(`/community/posts/${first.id}`)).body;
const detailAfter = (await call(`/community/posts/${first.id}`)).body;
check('Opening a post counts a view', detailAfter.views === detailBefore.views + 1, `${detailBefore.views} → ${detailAfter.views}`);
check('A malformed id is "not found", not a server error', (await call('/community/posts/not-a-uuid')).status === 404);
if (myPrivate) {
  const feedIds = new Set((await call('/community/feed?tab=latest&pageSize=30&page=1')).body.items.map((post) => post.id));
  check('An unpublished photograph never appears in the feed', !feedIds.has(myPrivate.id));
  check('An unpublished photograph cannot be opened publicly', (await call(`/community/posts/${myPrivate.id}`)).status === 404);
} else {
  console.log('SKIP  No unpublished photograph in the demo seed for the private-photo checks');
}

// ── APPRECIATE ───────────────────────────────────────────────────────────────
section('Appreciate');
const target = latest[1];
const v1 = visitor();
const startCount = (await call(`/community/posts/${target.id}/appreciation`)).body.count;
const a1 = await call(`/community/posts/${target.id}/appreciation`, { method: 'POST', visitor: v1 });
check('A visitor appreciates without signing in', a1.status === 200 && a1.body.appreciated && a1.body.count === startCount + 1, `${startCount} → ${a1.body.count}`);
const a1again = await call(`/community/posts/${target.id}/appreciation`, { method: 'POST', visitor: v1 });
check('Appreciating twice from one browser counts once', a1again.body.count === startCount + 1);
const v2 = visitor();
const a2 = await call(`/community/posts/${target.id}/appreciation`, { method: 'POST', visitor: v2 });
check('A second browser adds its own', a2.body.count === startCount + 2);
check('The state is per browser', (await call(`/community/posts/${target.id}/appreciation`, { visitor: v1 })).body.appreciated === true &&
  (await call(`/community/posts/${target.id}/appreciation`, { visitor: visitor() })).body.appreciated === false);
check('No visitor id and no account is refused', (await call(`/community/posts/${target.id}/appreciation`, { method: 'POST' })).status === 400);
check('A forged, malformed visitor id is refused', (await call(`/community/posts/${target.id}/appreciation`, { method: 'POST', visitor: 'x'.repeat(36) })).status === 400);
const w2 = await call(`/community/posts/${target.id}/appreciation`, { method: 'DELETE', visitor: v2 });
check('Withdrawing removes exactly one', w2.body.appreciated === false && w2.body.count === startCount + 1);
const feedState = (await call('/community/feed?tab=latest&pageSize=30', { visitor: v1 })).body.items.find((post) => post.id === target.id);
check('The feed shows the browser its own appreciation', feedState?.appreciated === true && feedState?.appreciations === startCount + 1);

const signedTarget = latest[2];
await call(`/community/posts/${signedTarget.id}/appreciation`, { method: 'DELETE', token: owner.token }); // re-runnable
const s0 = (await call(`/community/posts/${signedTarget.id}/appreciation`)).body.count;
const s1 = await call(`/community/posts/${signedTarget.id}/appreciation`, { method: 'POST', token: owner.token });
const s1again = await call(`/community/posts/${signedTarget.id}/appreciation`, { method: 'POST', token: owner.token });
check('A signed-in appreciation is the account’s, counted once', s1.body.count === s0 + 1 && s1again.body.count === s0 + 1);
check('It follows the account, not the browser', (await call(`/community/posts/${signedTarget.id}/appreciation`, { token: owner.token })).body.appreciated === true);
const claimTarget = latest[3];
const vc = visitor();
const c0 = (await call(`/community/posts/${claimTarget.id}/appreciation`, { method: 'POST', visitor: vc })).body.count;
const c1 = await call(`/community/posts/${claimTarget.id}/appreciation`, { method: 'POST', token: owner2.token, visitor: vc });
check('Signing in after appreciating claims it instead of counting twice', c1.body.count === c0 && c1.body.appreciated === true, `${c0} → ${c1.body.count}`);
if (myPrivate) {
  check('An unpublished photograph cannot be appreciated', (await call(`/community/posts/${myPrivate.id}/appreciation`, { method: 'POST', visitor: visitor() })).status === 404);
}

// Network cap: many fresh visitor ids from one network on one photograph.
const capTarget = latest[4];
let capStatus = 0;
let accepted = 0;
for (let index = 0; index < 11; index += 1) {
  const res = await call(`/community/posts/${capTarget.id}/appreciation`, { method: 'POST', visitor: visitor() });
  capStatus = res.status;
  if (res.status === 200) accepted += 1;
}
check('Fresh visitor ids from one network are capped per photograph', accepted === 10 && capStatus === 429, `${accepted} accepted, then HTTP ${capStatus}`);

// Burst: one identity hammering the button.
const burstTarget = latest[5];
const vb = visitor();
let burstStatus = 0;
for (let index = 0; index < 31; index += 1) {
  const res = await call(`/community/posts/${burstTarget.id}/appreciation`, { method: index % 2 ? 'DELETE' : 'POST', visitor: vb });
  burstStatus = res.status;
  if (res.status === 429) break;
}
check('Rapid repeated appreciating is rate limited', burstStatus === 429);

// Notifications reach the photographer.
const myPost = myApproved[0];
if (myPost) {
  await call(`/community/posts/${myPost.id}/appreciation`, { method: 'POST', token: owner.token });
  await call(`/community/posts/${myPost.id}/appreciation`, { method: 'POST', visitor: visitor() });
  const notes = await notificationsOf(artist);
  check('An account’s appreciation notifies the photographer by name', notes.some((note) => note.type === 'appreciation' && /appreciated/.test(note.title)));
}

// ── Comments ─────────────────────────────────────────────────────────────────
section('Comments');
const commentTarget = myPost ?? latest[6];
check('Commenting needs an account', (await call(`/community/posts/${commentTarget.id}/comments`, { method: 'POST', body: { body: 'Lovely light' } })).status === 401);
const posted = await call(`/community/posts/${commentTarget.id}/comments`, { method: 'POST', token: owner.token, body: { body: `The light on that wall is beautiful. (${RUN})` } });
check('A member comments', posted.status === 201 && posted.body.author?.name && posted.body.mine === true);
const publicComments = await call(`/community/posts/${commentTarget.id}/comments`);
check('Anyone can read comments', publicComments.status === 200 && publicComments.body.some((comment) => comment.id === posted.body.id && comment.mine === false));
check('An empty comment is refused', (await call(`/community/posts/${commentTarget.id}/comments`, { method: 'POST', token: owner.token, body: { body: '   ' } })).status === 422);
check('An over-long comment is refused', (await call(`/community/posts/${commentTarget.id}/comments`, { method: 'POST', token: owner.token, body: { body: 'x'.repeat(1001) } })).status === 422);
check('The same comment twice in a row is refused', (await call(`/community/posts/${commentTarget.id}/comments`, { method: 'POST', token: owner.token, body: { body: `The light on that wall is beautiful. (${RUN})` } })).status === 409);
const other = await call(`/community/posts/${commentTarget.id}/comments`, { method: 'POST', token: owner2.token, body: { body: `Agreed - where was this? (${RUN})` } });
check('Nobody deletes someone else’s comment', (await call(`/community/comments/${other.body.id}`, { method: 'DELETE', token: owner.token })).status === 403);
check('An author deletes their own', (await call(`/community/comments/${other.body.id}`, { method: 'DELETE', token: owner2.token })).status === 204);
check('A photographer cannot moderate', (await call(`/admin/community/comments/${posted.body.id}`, { method: 'PATCH', token: artist.token, body: { status: 'hidden' } })).status === 403);
const hidden = await call(`/admin/community/comments/${posted.body.id}`, { method: 'PATCH', token: manager.token, body: { status: 'hidden' } });
check('A manager hides a comment', hidden.status === 200 && hidden.body.status === 'hidden');
check('A hidden comment leaves the public thread', !(await call(`/community/posts/${commentTarget.id}/comments`)).body.some((comment) => comment.id === posted.body.id));
check('Moderators see it in their list', (await call('/admin/community/comments', { token: manager.token })).body.some((comment) => comment.id === posted.body.id && comment.status === 'hidden'));
if (myPost) {
  check('A comment notifies the photographer', (await notificationsOf(artist)).some((note) => note.type === 'comment'));
}

// ── Discovery and follows ────────────────────────────────────────────────────
section('Discovery');
const discover = await call('/community/photographers?pageSize=48');
check('Discover lists photographers with previews and real counts', discover.status === 200 && discover.body.items.length > 0 &&
  discover.body.items.every((card) => card.photoCount > 0 && card.previews.length > 0 && typeof card.followers === 'number'));
const bangalore = await call('/community/photographers?group=around_bengaluru&pageSize=48');
check('Around Bangalore keeps Bengaluru photographers', bangalore.body.items.every((card) => /bengaluru|bangalore/i.test(card.city ?? '')), `${bangalore.body.total}`);
const architecture = await call('/community/photographers?category=architecture&pageSize=48');
check('A category filter finds photographers who shoot it', architecture.status === 200 && architecture.body.total > 0);
const searchName = discover.body.items[0].name.split(' ')[0];
check('Search finds a photographer by name', (await call(`/community/photographers?q=${encodeURIComponent(searchName)}`)).body.items.some((card) => card.name.includes(searchName)));
const groups = await call('/community/photographers/groups');
check('Recommendation shelves are real groups, empty ones left out', groups.status === 200 && groups.body.every((shelf) => shelf.total > 0 && shelf.photographers.length > 0), groups.body.map((shelf) => shelf.group).join(', '));
const alreadyFollowing = (await call('/community/photographers?pageSize=48', { token: owner2.token })).body.items.find((card) => card.id === artist.id)?.following;
if (alreadyFollowing) await call(`/users/artists/${artist.id}/follow`, { method: 'POST', token: owner2.token });
const followed = await call(`/users/artists/${artist.id}/follow`, { method: 'POST', token: owner2.token });
check('Following a photographer works', followed.status === 200 && followed.body.following === true);
const afterFollow = (await call('/community/photographers?pageSize=48', { token: owner2.token })).body.items.find((card) => card.id === artist.id);
check('Discover shows it as followed', afterFollow?.following === true);
check('A new follower notifies the photographer', (await notificationsOf(artist)).some((note) => note.type === 'new_follower'));

// Profile visits: once per visitor per day; your own never counts.
const visitsBefore = (await call('/community/me/insights', { token: artist.token })).body.profileVisits;
const vv = visitor();
await call(`/community/photographers/${artist.id}/visit`, { method: 'POST', visitor: vv });
await call(`/community/photographers/${artist.id}/visit`, { method: 'POST', visitor: vv });
await call(`/community/photographers/${artist.id}/visit`, { method: 'POST', token: artist.token });
const visitsAfter = (await call('/community/me/insights', { token: artist.token })).body.profileVisits;
check('A profile visit counts once per visitor per day, never your own', visitsAfter === visitsBefore + 1, `${visitsBefore} → ${visitsAfter}`);

// ── Sidebar ──────────────────────────────────────────────────────────────────
section('Sidebar');
const side = await call('/community/sidebar');
check('The sidebar answers signed out', side.status === 200 && Array.isArray(side.body.trendingCategories) && Array.isArray(side.body.featuredPhotographs));
check('Announcements are for members only', side.body.announcements.length === 0);
check('Themes in the sidebar are published ones', side.body.themes.every((theme) => theme.status === 'published'));

// ── Locations: who may do what ───────────────────────────────────────────────
section('Locations');
const location = {
  name: `Check Cafe ${Date.now()}`,
  category: 'cafe',
  addressLine1: '12, 4th Cross, Jayanagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pin: '560011',
  country: 'India',
  latitude: 12.925,
  longitude: 77.5938,
  description: 'Created by the community check.',
  phone: '+91 90000 00000',
  websiteUrl: 'https://example.com',
};
check('Signed out cannot reach location management', (await call('/admin/locations')).status === 401);
check('A photographer cannot', (await call('/admin/locations', { token: artist.token })).status === 403);
check('Operations cannot (no locations module)', (await call('/admin/locations', { token: ops.token })).status === 403);
check('Neither can a photographer create one', (await call('/admin/locations', { method: 'POST', token: artist.token, body: location })).status === 403);
const created = await call('/admin/locations', { method: 'POST', token: manager.token, body: location });
check('A manager adds a location', created.status === 201 && created.body.slug && created.body.branch === 'Bengaluru' && created.body.canEdit === true);
check('Coordinates out of range are refused', (await call('/admin/locations', { method: 'POST', token: manager.token, body: { ...location, latitude: 123 } })).status === 422);
check('An unknown category is refused', (await call('/admin/locations', { method: 'POST', token: manager.token, body: { ...location, category: 'castle' } })).status === 422);
const edited = await call(`/admin/locations/${created.body.id}`, { method: 'PATCH', token: manager.token, body: { description: 'Edited by the check.' } });
check('A manager edits a location in their branch', edited.status === 200 && edited.body.description === 'Edited by the check.');
check('A manager cannot delete a location', (await call(`/admin/locations/${created.body.id}`, { method: 'DELETE', token: manager.token })).status === 403);
const publicLocation = await call(`/community/locations/${created.body.slug}`);
check('An active location has a public page', publicLocation.status === 200 && publicLocation.body.installations.length === 0);
check('Nib & Nosh Cafe is seeded with its verified address', (await call('/community/locations/nib-and-nosh-cafe')).body.addressLine1 === 'No. 59, 13, 19th Main Road');

// Branches: a manager is held to theirs.
const settings = (await call('/admin/finance/settings', { token: ceo.token })).body;
await call('/admin/finance/settings', {
  method: 'PUT',
  token: ceo.token,
  body: {
    autoApproveLimit: settings.autoApproveLimit,
    requireSeparateApprover: settings.requireSeparateApprover,
    approvalRouting: settings.approvalRouting,
    priceOverrideApprovalPercent: settings.priceOverrideApprovalPercent,
    branches: ['Bengaluru', 'Mysuru'],
  },
});
const mysuru = await call('/admin/locations', { method: 'POST', token: ceo.token, body: { ...location, name: `Mysuru Check ${Date.now()}`, city: 'Mysuru', latitude: 12.2958, longitude: 76.6394, branch: 'Mysuru' } });
check('The CEO adds a location for another branch', mysuru.status === 201 && mysuru.body.branch === 'Mysuru');
check('A Bengaluru manager cannot edit a Mysuru location', (await call(`/admin/locations/${mysuru.body.id}`, { method: 'PATCH', token: manager.token, body: { description: 'x' } })).status === 404);
check('…or create one for Mysuru', (await call('/admin/locations', { method: 'POST', token: manager.token, body: { ...location, name: 'Not mine', branch: 'Mysuru' } })).status === 403);
check('…and does not see it in their list', !(await call('/admin/locations', { token: manager.token })).body.some((row) => row.id === mysuru.body.id));
check('The CEO sees every location', (await call('/admin/locations', { token: ceo.token })).body.some((row) => row.id === mysuru.body.id));

// ── Installations: ARTINU in Spaces ──────────────────────────────────────────
section('Installations');
const [photoA, photoB, photoC] = myApproved;
check('A photographer cannot manage installations', (await call('/admin/installations', { token: artist.token })).status === 403);
const install = await call('/admin/installations', {
  method: 'POST',
  token: manager.token,
  body: { locationId: created.body.id, artworkIds: [photoA.id, photoB.id], placement: 'Main wall', frameStyle: 'Walnut, white mat', publish: true },
});
check('A manager installs two photographs at once', install.status === 201 && install.body.created.length === 2 && install.body.skipped.length === 0);
const repeat = await call('/admin/installations', { method: 'POST', token: manager.token, body: { locationId: created.body.id, artworkIds: [photoA.id], publish: true } });
check('The same photograph is not installed twice in one space', repeat.body.created.length === 0 && repeat.body.skipped.length === 1);
if (myPrivate) {
  const unpublished = await call('/admin/installations', { method: 'POST', token: manager.token, body: { locationId: created.body.id, artworkIds: [myPrivate.id], publish: true } });
  check('An unpublished photograph cannot be installed', unpublished.body.created.length === 0 && /not published/.test(unpublished.body.skipped[0]?.reason ?? ''));
}
const elsewhere = await call('/admin/installations', { method: 'POST', token: ceo.token, body: { locationId: mysuru.body.id, artworkIds: [photoA.id], publish: true } });
check('One photograph can hang in several spaces', elsewhere.status === 201 && elsewhere.body.created.length === 1);
const spaces = await call('/community/in-spaces');
const shown = spaces.body.installations.filter((item) => item.location.id === created.body.id);
check('Published installations appear in ARTINU in Spaces', shown.length === 2 && shown.every((item) => item.artwork.imageUrl && item.artist.name && item.location.addressLine1));
check('…referencing the existing photograph, not a copy', shown.some((item) => item.artwork.id === photoA.id && item.artwork.imageUrl === photoA.imageUrl));
check('The photographer is told their work is on display', (await notificationsOf(artist)).some((note) => note.type === 'installation_published'));
const draft = await call('/admin/installations', { method: 'POST', token: manager.token, body: { locationId: created.body.id, artworkIds: [photoC.id], publish: false } });
const draftId = draft.body.created[0]?.id;
check('A draft is not public', !(await call('/community/in-spaces')).body.installations.some((item) => item.id === draftId));
const published = await call(`/admin/installations/${draftId}`, { method: 'PATCH', token: manager.token, body: { state: 'active' } });
check('Publishing a draft puts it on display', published.status === 200 && published.body.state === 'active' && published.body.installedAt);
const removed = await call(`/admin/installations/${draftId}`, { method: 'PATCH', token: manager.token, body: { state: 'removed' } });
check('Removing takes it off display and keeps the record', removed.body.state === 'removed' && removed.body.removedAt && !(await call('/community/in-spaces')).body.installations.some((item) => item.id === draftId));
const history = await call(`/admin/installations/${draftId}/history`, { token: manager.token });
check('Its history shows every step', history.status === 200 && history.body.length >= 3 && history.body.some((entry) => /Removed/.test(entry.summary)), history.body.map((entry) => entry.action).join(' ← '));
const changed = await call(`/admin/installations/${install.body.created[1].id}`, { method: 'PATCH', token: manager.token, body: { artworkId: photoC.id } });
check('An installation’s photograph can be changed', changed.status === 200 && changed.body.artwork.id === photoC.id);
check('A published installation cannot be deleted, only removed', (await call(`/admin/installations/${install.body.created[0].id}`, { method: 'DELETE', token: manager.token })).status === 409);
check('A location with history cannot be deleted', (await call(`/admin/locations/${created.body.id}`, { method: 'DELETE', token: ceo.token })).status === 409);
const empty = await call('/admin/locations', { method: 'POST', token: ceo.token, body: { ...location, name: `Empty ${Date.now()}` } });
check('The CEO deletes a location that never held anything', (await call(`/admin/locations/${empty.body.id}`, { method: 'DELETE', token: ceo.token })).status === 204);
const deactivated = await call(`/admin/locations/${created.body.id}`, { method: 'PATCH', token: manager.token, body: { status: 'inactive' } });
check('An inactive location leaves the public views', deactivated.body.status === 'inactive' &&
  (await call(`/community/locations/${created.body.slug}`)).status === 404 &&
  !(await call('/community/map')).body.locations.some((row) => row.id === created.body.id));
check('Staff can still open its page', (await call(`/community/locations/${created.body.slug}`, { token: manager.token })).status === 200);

// ── Map ──────────────────────────────────────────────────────────────────────
section('Explore map');
const map = await call('/community/map');
check('The map has photographs and spaces', map.status === 200 && map.body.photos.length > 0 && map.body.locations.length > 0);
check('Every photograph on the map has coordinates', map.body.photos.every((photo) => typeof photo.latitude === 'number' && typeof photo.longitude === 'number'));
const pinned = await call(`/artworks/${photoB.id}`, { method: 'PATCH', token: artist.token, body: { latitude: 12.99, longitude: 77.55 } });
check('A photographer pins their photograph', pinned.status === 200);
const pinnedOnMap = (await call('/community/map')).body.photos.find((photo) => photo.id === photoB.id);
check('…and it appears where they put it', pinnedOnMap?.latitude === 12.99 && pinnedOnMap?.longitude === 77.55);
check('Latitude without longitude is refused', (await call(`/artworks/${photoB.id}`, { method: 'PATCH', token: artist.token, body: { latitude: 12.9 } })).status === 422);
const mapStreet = await call('/community/map?category=street');
check('The map filters by category', mapStreet.body.photos.every((photo) => photo.category === 'street'));

// ── Themes ───────────────────────────────────────────────────────────────────
section('Themes');
const publicThemes = (await call('/community/themes')).body;
check('Only published themes are public', publicThemes.length > 0 && publicThemes.every((theme) => theme.status === 'published'));
const drafts = (await call('/admin/community/themes', { token: manager.token })).body.filter((theme) => theme.status === 'draft');
check('Drafts are visible to managers only', drafts.length > 0 && (await call(`/community/themes/${drafts[0].slug}`)).status === 404);
check('A photographer cannot create a theme', (await call('/admin/community/themes', { method: 'POST', token: artist.token, body: { title: 'Nope' } })).status === 403);
const todayIso = new Date().toISOString().slice(0, 10);
const nextWeek = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
const theme = await call('/admin/community/themes', { method: 'POST', token: manager.token, body: { title: `Check Theme ${Date.now()}`, description: 'For the check.', startsOn: todayIso, endsOn: nextWeek, status: 'published' } });
check('A manager publishes a theme', theme.status === 201 && theme.body.status === 'published');
check('Dates must run forwards', (await call('/admin/community/themes', { method: 'POST', token: manager.token, body: { title: 'Backwards', startsOn: nextWeek, endsOn: todayIso } })).status === 400);
check('Photographers are told a theme is open', (await notificationsOf(artist)).some((note) => note.type === 'theme_published'));
const entry = await call(`/community/themes/${theme.body.id}/entries`, { method: 'POST', token: artist.token, body: { artworkId: photoA.id, note: 'Walking home' } });
check('A photographer enters their own photograph', entry.status === 201);
check('…once', (await call(`/community/themes/${theme.body.id}/entries`, { method: 'POST', token: artist.token, body: { artworkId: photoA.id } })).status === 409);
const someoneElses = latest.find((post) => post.artist.id !== artist.id);
check('…and never someone else’s', (await call(`/community/themes/${theme.body.id}/entries`, { method: 'POST', token: artist.token, body: { artworkId: someoneElses.id } })).status === 404);
check('A space owner cannot enter', (await call(`/community/themes/${theme.body.id}/entries`, { method: 'POST', token: owner.token, body: { artworkId: photoA.id } })).status === 403);
await call(`/community/themes/${theme.body.id}/entries`, { method: 'POST', token: artist.token, body: { artworkId: photoB.id } });
await call(`/community/themes/${theme.body.id}/entries`, { method: 'POST', token: artist.token, body: { artworkId: photoC.id } });
if (myApproved[3]) {
  check('Up to three entries per photographer', (await call(`/community/themes/${theme.body.id}/entries`, { method: 'POST', token: artist.token, body: { artworkId: myApproved[3].id } })).status === 409);
}
const themePage = await call(`/community/themes/${theme.body.slug}`, { token: artist.token });
check('The theme page lists entries and yours', themePage.status === 200 && themePage.body.entries.length === 3 && themePage.body.mySubmissions.includes(photoA.id));
check('Withdrawing an entry', (await call(`/community/themes/${theme.body.id}/entries/${photoC.id}`, { method: 'DELETE', token: artist.token })).status === 204);
const removedTheme = await call(`/admin/community/themes/${theme.body.id}`, { method: 'DELETE', token: manager.token });
check('A theme with entries is archived, not deleted', removedTheme.body.archived === true);

// ── Insights and activity ────────────────────────────────────────────────────
section('Insights');
const insights = await call('/community/me/insights', { token: artist.token });
check('A photographer sees their own figures', insights.status === 200 && insights.body.appreciations >= 2 && insights.body.followers >= 1 && insights.body.installations >= 1,
  `appreciations ${insights.body.appreciations}, followers ${insights.body.followers}, installations ${insights.body.installations}, visits ${insights.body.profileVisits}`);
check('Their activity names members and groups visitors', insights.body.recentActivity.some((item) => item.kind === 'appreciation'));
check('A space owner has no photographer dashboard', (await call('/community/me/insights', { token: owner.token })).status === 403);
const ceoInsights = await call('/admin/community/insights?days=30', { token: ceo.token });
check('The CEO sees community insights', ceoInsights.status === 200 && ceoInsights.body.totals.photographers > 0 && ceoInsights.body.totals.appreciations > 0 && ceoInsights.body.registrationsTrend.length > 0);
check('…counted from rows', ceoInsights.body.totals.partnerLocations === (await call('/community/map')).body.locations.length);
check('A manager does not', (await call('/admin/community/insights', { token: manager.token })).status === 403);
check('Nor a photographer', (await call('/admin/community/insights', { token: artist.token })).status === 403);
const activity = await call('/community/me/activity', { token: owner.token });
check('Members see their own activity', activity.status === 200 && activity.body.some((item) => item.kind === 'appreciation') && activity.body.some((item) => item.kind === 'comment'));
check('Activity needs an account', (await call('/community/me/activity')).status === 401);

// ── Summary ──────────────────────────────────────────────────────────────────
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} community checks passed.`);
if (failed.length) {
  console.log('Failed:');
  for (const result of failed) console.log(`  - ${result.name}${result.detail ? ` (${result.detail})` : ''}`);
}
process.exit(failed.length ? 1 : 0);
