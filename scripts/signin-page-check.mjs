/**
 * Acceptance checks for the sign-in page's photography and Console → Sign-in
 * Page Manager: the public read, who may change what (server-side), validation,
 * ordering, activation, approval filtering, metadata and the audit trail.
 *
 * Runs against an ISOLATED in-memory API - never the production database:
 *
 *   cd server && DATA_DRIVER=memory MEMORY_PERSIST=false SEED_DEMO_DATA=true \
 *     STORAGE_DRIVER=local SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= \
 *     READ_ONLY_MODE=false PORT=4310 npx tsx src/index.ts
 *   node scripts/signin-page-check.mjs 4310
 *
 * Use a fresh instance each time: it adds and removes slides as it goes. It
 * refuses to run against anything reporting a Supabase data driver.
 */
const BASE = `http://localhost:${process.argv[2] ?? 4310}/api`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push(Boolean(ok));
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
};

async function call(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

async function signIn(email, password) {
  const res = await call('/auth/sign-in', { method: 'POST', body: { email, password } });
  if (res.status !== 200) throw new Error(`Could not sign in ${email}: ${res.status}`);
  return { token: res.body.accessToken, user: res.body.user };
}

const health = await call('/health');
if (health.body?.drivers?.data !== 'memory') {
  console.error(`Refusing to run: the API reports data driver "${health.body?.drivers?.data}". Use an in-memory instance.`);
  process.exit(2);
}

const [ceo, manager, it, photographer, space] = await Promise.all([
  signIn('ceo@artinu.in', 'ARTINU@CEO2026'),
  signIn('manager@artinu.in', 'ARTINU@Mgr2026'),
  signIn('it@artinu.in', 'ARTINU@IT2026'),
  signIn('photographer.demo@artinu.in', 'ARTINU@Photo2026'),
  signIn('restaurant.demo@artinu.in', 'ARTINU@Rest2026'),
]);

const PUBLIC_KEYS = ['caption', 'height', 'imageUrl', 'imageVariants', 'key', 'location', 'photographer', 'thumbnailUrl', 'title', 'width'];

// ── The public page before anything is curated ──────────────────────────────
const first = await call('/signin-page');
check('The public sign-in page answers without signing in', first.status === 200);
check('With nothing curated it uses gallery photographs', first.body.source === 'gallery' && first.body.slides.length > 0 && first.body.slides.length <= 6);
check(
  'Defaults: 5 seconds, autoplay, pause on hover, fade',
  first.body.settings.intervalMs === 5000 && first.body.settings.autoplay && first.body.settings.pauseOnHover && first.body.settings.transition === 'fade',
  JSON.stringify(first.body.settings),
);
check('Default background: subtle blur and a darkening overlay', first.body.background?.blur === 6 && first.body.background?.overlay === 45);
check(
  'The default background is a photograph the carousel is not showing',
  first.body.background && !first.body.slides.some((slide) => slide.imageUrl === first.body.background.imageUrl),
);
check(
  'Slides carry only public fields',
  first.body.slides.every((slide) => Object.keys(slide).sort().join() === PUBLIC_KEYS.join()),
  Object.keys(first.body.slides[0] ?? {}).sort().join(),
);

// Metadata must be the photograph's own: compare with the public gallery.
const gallery = (await call('/artworks?pageSize=60&sort=popular')).body.items;
const byImage = new Map(gallery.map((artwork) => [artwork.imageUrl, artwork]));
check(
  'Each slide shows its photograph\'s real title, photographer and place',
  first.body.slides.every((slide) => {
    const artwork = byImage.get(slide.imageUrl);
    return artwork && artwork.title === slide.title && artwork.artist.name === slide.photographer && (artwork.location ?? null) === slide.location;
  }),
);

// ── Who may do what - enforced by the API ───────────────────────────────────
check('Signed out: the manager endpoints refuse (401)', (await call('/admin/signin-page/slides')).status === 401);
check('A photographer is refused (403)', (await call('/admin/signin-page/slides', { token: photographer.token })).status === 403);
check('A space owner is refused (403)', (await call('/admin/signin-page/slides', { token: space.token })).status === 403);
check('IT holds the content module but not this - refused (403)', (await call('/admin/signin-page/slides', { token: it.token })).status === 403);
check('A manager can open the carousel', (await call('/admin/signin-page/slides', { token: manager.token })).status === 200);
check('A manager can read the settings, for the preview', (await call('/admin/signin-page/settings', { token: manager.token })).status === 200);

const settings0 = (await call('/admin/signin-page/settings', { token: ceo.token })).body;
const baseSettings = {
  intervalSeconds: settings0.intervalSeconds,
  autoplay: settings0.autoplay,
  pauseOnHover: settings0.pauseOnHover,
  transition: settings0.transition,
  backgroundArtworkId: settings0.backgroundArtworkId,
  overlay: settings0.overlay,
  blur: settings0.blur,
};
check('A manager cannot change the background or timing (403)', (await call('/admin/signin-page/settings', { method: 'PUT', token: manager.token, body: { ...baseSettings, intervalSeconds: 8 } })).status === 403);
check('Nor can IT (403)', (await call('/admin/signin-page/settings', { method: 'PUT', token: it.token, body: baseSettings })).status === 403);

// ── Adding slides ───────────────────────────────────────────────────────────
const [a, b, c, d] = gallery;
const added = await call('/admin/signin-page/slides', {
  method: 'POST',
  token: manager.token,
  body: { artworkId: a.id, titleOverride: 'Morning, Reframed', caption: 'A quiet start to the day.', isActive: true },
});
check('A manager adds a photograph to the carousel', added.status === 201 && added.body.artworkId === a.id, `${added.status} ${JSON.stringify(added.body)}`);
check('…referencing the artwork rather than copying it', added.body.artwork?.imageUrl === a.imageUrl);
check('…credited from the photograph itself', added.body.artwork?.photographer === a.artist.name && added.body.artwork?.title === a.title);
check('…with who did it recorded', added.body.updatedByName !== undefined && typeof added.body.updatedAt === 'string');

const sameTitle = await call('/admin/signin-page/slides', { method: 'POST', token: ceo.token, body: { artworkId: b.id, titleOverride: b.title, isActive: true } });
check('The CEO adds one too', sameTitle.status === 201);
check('A display title equal to the photograph\'s own is not stored as an override', sameTitle.body.titleOverride === null);
const hidden = await call('/admin/signin-page/slides', { method: 'POST', token: ceo.token, body: { artworkId: c.id, isActive: false } });
check('A slide can be added inactive', hidden.status === 201 && hidden.body.isActive === false);

check('The same photograph twice is refused (409)', (await call('/admin/signin-page/slides', { method: 'POST', token: ceo.token, body: { artworkId: a.id } })).status === 409);
check('A malformed artwork id is refused (422)', (await call('/admin/signin-page/slides', { method: 'POST', token: ceo.token, body: { artworkId: 'nope' } })).status === 422);
check('An unknown photograph is refused (404)', (await call('/admin/signin-page/slides', { method: 'POST', token: ceo.token, body: { artworkId: '00000000-0000-4000-8000-000000000000' } })).status === 404);
check('A caption over 280 characters is refused (422)', (await call('/admin/signin-page/slides', { method: 'POST', token: ceo.token, body: { artworkId: d.id, caption: 'x'.repeat(281) } })).status === 422);
check('A blank display title is refused (422)', (await call('/admin/signin-page/slides', { method: 'POST', token: ceo.token, body: { artworkId: d.id, titleOverride: '   ' } })).status === 422);
check('A photographer cannot add one (403)', (await call('/admin/signin-page/slides', { method: 'POST', token: photographer.token, body: { artworkId: d.id } })).status === 403);

// ── The public page now shows the curated slides only ───────────────────────
let page = (await call('/signin-page')).body;
check('Once slides are active the page shows them, not the gallery', page.source === 'curated');
check('Only active slides are public', page.slides.length === 2 && !page.slides.some((slide) => slide.imageUrl === c.imageUrl), String(page.slides.length));
check('In the order they were added', page.slides[0].imageUrl === a.imageUrl && page.slides[1].imageUrl === b.imageUrl);
check('With the display title and caption', page.slides[0].title === 'Morning, Reframed' && page.slides[0].caption === 'A quiet start to the day.');
check('…and the photographer still the real one', page.slides[0].photographer === a.artist.name);

// ── Reorder, activate, deactivate, edit ─────────────────────────────────────
const order = [hidden.body.id, sameTitle.body.id, added.body.id];
const reordered = await call('/admin/signin-page/slides/order', { method: 'PUT', token: manager.token, body: { ids: order } });
check('A manager reorders the carousel', reordered.status === 200 && reordered.body.map((slide) => slide.id).join() === order.join());
check('A partial order is refused (400)', (await call('/admin/signin-page/slides/order', { method: 'PUT', token: ceo.token, body: { ids: order.slice(1) } })).status === 400);
page = (await call('/signin-page')).body;
check('The public order follows', page.slides[0].imageUrl === b.imageUrl && page.slides[1].imageUrl === a.imageUrl);

const activated = await call(`/admin/signin-page/slides/${hidden.body.id}`, { method: 'PATCH', token: manager.token, body: { isActive: true } });
check('Activating a slide', activated.status === 200 && activated.body.isActive === true);
page = (await call('/signin-page')).body;
check('…puts it on the public page, in its place', page.slides.length === 3 && page.slides[0].imageUrl === c.imageUrl);
const deactivated = await call(`/admin/signin-page/slides/${added.body.id}`, { method: 'PATCH', token: ceo.token, body: { isActive: false } });
check('Deactivating a slide', deactivated.status === 200 && deactivated.body.isActive === false);
page = (await call('/signin-page')).body;
check('…takes it off the public page', !page.slides.some((slide) => slide.imageUrl === a.imageUrl));

const edited = await call(`/admin/signin-page/slides/${sameTitle.body.id}`, { method: 'PATCH', token: manager.token, body: { titleOverride: 'Second Light', caption: null } });
check('Editing the display details', edited.status === 200 && edited.body.titleOverride === 'Second Light');
check('A malformed slide id is a 404, not an error', (await call('/admin/signin-page/slides/not-a-uuid', { method: 'PATCH', token: ceo.token, body: { isActive: true } })).status === 404);

// ── A photograph that leaves the gallery leaves the sign-in page ────────────
const own = (await call(`/artworks?artistId=${photographer.user.id}&pageSize=10`)).body.items[0];
const ownSlide = await call('/admin/signin-page/slides', { method: 'POST', token: ceo.token, body: { artworkId: own.id, isActive: true } });
check('A photographer\'s photograph is added', ownSlide.status === 201);
const removedByOwner = await call(`/artworks/${own.id}`, { method: 'DELETE', token: photographer.token });
check('The photographer deletes that photograph', removedByOwner.status === 200, String(removedByOwner.status));
page = (await call('/signin-page')).body;
check('…and the public page no longer shows it', !page.slides.some((slide) => slide.imageUrl === own.imageUrl));
const ownAdmin = (await call('/admin/signin-page/slides', { token: ceo.token })).body.find((slide) => slide.id === ownSlide.body.id);
check('Console marks it as not publishable', ownAdmin?.publishable === false);
check('…and refuses to activate it (400)', (await call(`/admin/signin-page/slides/${ownSlide.body.id}`, { method: 'PATCH', token: ceo.token, body: { isActive: true } })).status === 400);

// ── Background and timing: the CEO's ────────────────────────────────────────
check('An unapproved background is refused (400)', (await call('/admin/signin-page/settings', { method: 'PUT', token: ceo.token, body: { ...baseSettings, backgroundArtworkId: own.id } })).status === 400);
for (const [label, patch] of [
  ['an interval under 3 seconds', { intervalSeconds: 2 }],
  ['an interval over 30 seconds', { intervalSeconds: 31 }],
  ['an overlay over 85%', { overlay: 90 }],
  ['a blur over 24px', { blur: 25 }],
  ['an unknown transition', { transition: 'zoom' }],
]) {
  check(`Settings refuse ${label} (422)`, (await call('/admin/signin-page/settings', { method: 'PUT', token: ceo.token, body: { ...baseSettings, ...patch } })).status === 422);
}
const saved = await call('/admin/signin-page/settings', {
  method: 'PUT',
  token: ceo.token,
  body: { ...baseSettings, intervalSeconds: 8, transition: 'slide', backgroundArtworkId: d.id, overlay: 60, blur: 10, pauseOnHover: false },
});
check('The CEO saves background and timing', saved.status === 200 && saved.body.background?.title === d.title, String(saved.status));
page = (await call('/signin-page')).body;
check('The public page uses the chosen background', page.background?.imageUrl === d.imageUrl && page.background?.title === d.title);
check('…with its overlay and blur', page.background?.overlay === 60 && page.background?.blur === 10);
check('…and the new timing', page.settings.intervalMs === 8000 && page.settings.transition === 'slide' && page.settings.pauseOnHover === false);
check('Changing the background did not touch the carousel', page.source === 'curated' && page.slides.length === 2);

// ── Remove ──────────────────────────────────────────────────────────────────
const removed = await call(`/admin/signin-page/slides/${hidden.body.id}`, { method: 'DELETE', token: manager.token });
check('A manager removes a slide', removed.status === 204);
page = (await call('/signin-page')).body;
check('…it is gone from the public page', !page.slides.some((slide) => slide.imageUrl === c.imageUrl));
check('…and the photograph is still in the gallery', (await call(`/artworks/${c.id}`)).status === 200);

// ── The audit trail ─────────────────────────────────────────────────────────
const audit = (await call('/admin/audit?q=signin&pageSize=100', { token: ceo.token })).body;
const actions = new Set((audit.items ?? audit).map((entry) => entry.action));
for (const action of ['signin.slide_added', 'signin.slides_reordered', 'signin.slide_activated', 'signin.slide_deactivated', 'signin.slide_updated', 'signin.slide_removed', 'signin.settings_updated']) {
  check(`Audited: ${action}`, actions.has(action));
}

const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} sign-in page checks passed.`);
process.exit(passed === results.length ? 0 : 1);
