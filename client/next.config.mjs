import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, '..');

/**
 * Public settings from the repo-root .env, as Vite read them (envDir: '..').
 *
 * Only VITE_* and NEXT_PUBLIC_* keys are taken. The same file holds the
 * server's secrets (Supabase service key and so on); those are never read here,
 * so they cannot reach a client bundle. A value already in the process
 * environment (Vercel's settings, a shell export) wins over the file, as it did
 * with Vite.
 */
function publicEnvFromRootFile() {
  const file = path.join(repoRoot, '.env');
  if (!existsSync(file)) return {};
  const values = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(VITE_[A-Z0-9_]+|NEXT_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}
const fromFile = publicEnvFromRootFile();
/** First defined value among the names: the new NEXT_PUBLIC_ name, then the original VITE_ one. */
function pick(...names) {
  for (const name of names) {
    const value = process.env[name] ?? fromFile[name];
    if (value !== undefined) return value;
  }
  return undefined;
}

/*
  The variables the client reads, mapped from their original VITE_ names so the
  existing Vercel project settings and local .env files keep working unchanged.
  A variable that is not set stays undefined, and the code keeps its original
  fallback ('/api' for the API, OpenStreetMap for the map).
*/
const clientEnv = Object.fromEntries(
  Object.entries({
    NEXT_PUBLIC_API_URL: pick('NEXT_PUBLIC_API_URL', 'VITE_API_URL'),
    NEXT_PUBLIC_MAP_TILE_URL: pick('NEXT_PUBLIC_MAP_TILE_URL', 'VITE_MAP_TILE_URL'),
    NEXT_PUBLIC_MAP_ATTRIBUTION: pick('NEXT_PUBLIC_MAP_ATTRIBUTION', 'VITE_MAP_ATTRIBUTION'),
  }).filter(([, value]) => value !== undefined),
);

/** The API's origin, for the local /api and /uploads proxy. */
const apiOrigin = () => (clientEnv.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/api\/?$/, '');

/*
  Address twins (migration stage 3): an address whose first paint depends on
  its query string is rewritten to a twin of its page that renders with it,
  because a page built ahead never sees the query string. The parameters are
  the ones each page reads:

    /artists              genre, q                    ArtistsPage
    /community            tab, category               CommunityFeedPage
    /community/discover   group, category, q, city    DiscoverPage

  An address with none of them is served by the page itself, and
  src/lib/router.tsx maps the twins' paths back to the address the
  visitor sees. Their paths can never be a real page's:

    /artists/genre/<genre>   two segments, where an artist's page has one
    /…/_search               a %5F folder: a segment starting with "_", which
                             no artist slug can have (slugify drops them)

  (The genre twin is not a %5F folder because Next.js 16.5.1 does not build a
  %5F folder's generateStaticParams pages ahead; it only renders them on demand.)
*/
function addressTwins() {
  const query = (key, value) => ({ type: 'query', key, ...(value ? { value } : {}) });
  const anyOf = (source, keys, destination) => keys.map((key) => ({ source, has: [query(key)], destination }));
  return [
    // A search can be anything, so it is rendered per request - with or without a genre.
    { source: '/artists', has: [query('q')], destination: '/artists/_search' },
    // A genre on its own has a page built ahead.
    {
      source: '/artists',
      has: [query('genre', '(?<genre>[^/]+)')],
      missing: [query('q')],
      destination: '/artists/genre/:genre',
    },
    ...anyOf('/community', ['tab', 'category'], '/community/_search'),
    ...anyOf('/community/discover', ['group', 'category', 'q', 'city'], '/community/discover/_search'),
  ];
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: clientEnv,
  reactStrictMode: true,
  // Vite's static build sent no X-Powered-By header; neither does this.
  poweredByHeader: false,
  // The shared workspace is TypeScript source, as Vite consumed it.
  transpilePackages: ['@artinu/shared'],
  // npm workspaces: dependencies live at the repo root.
  outputFileTracingRoot: repoRoot,
  /*
    Built with webpack (next build --webpack), not Turbopack. @artinu/shared
    is TypeScript source written in the NodeNext style - `export * from
    './constants.js'` for constants.ts - and so is the server that shares it.
    Vite maps .js to .ts on its own; Turbopack (16.5) has no extension alias and
    cannot resolve those imports at all, while webpack does it with
    resolve.extensionAlias. Changing the shared package's imports instead would
    change the server's code, which this migration must not touch.
  */
  webpack(config) {
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
    };
    return config;
  },
  async rewrites() {
    return {
      beforeFiles: [
        /*
          Address twins (migration stage 3): pages whose first paint depends on
          their query string, sent to a twin that renders with it on the server.
          The visitor's address does not change. See "Address twins" in
          src/lib/router.tsx, which maps these paths back.
        */
        ...addressTwins(),
        /*
          Vite's dev and preview servers proxied /api and /uploads to the API.
          That proxy never existed on Vercel, where the client calls the API by
          its own address. So these run everywhere except Vercel - same as before.
        */
        ...(process.env.VERCEL
          ? []
          : [
              { source: '/api/:path*', destination: `${apiOrigin()}/api/:path*` },
              { source: '/uploads/:path*', destination: `${apiOrigin()}/uploads/:path*` },
            ]),
      ],
    };
  },
  /*
    The redirects and security headers the Vite site set in vercel.json, so the
    Next.js server behaves the same wherever it runs, locally included. Since
    migration stage 5 these are the only copies (vercel.json is gone).
  */
  async redirects() {
    return [
      ...['siya', 'ayush', 'kiran', 'oum', 'alen'].map((name) => ({
        source: `/artists/${name}.html`,
        destination: '/',
        permanent: true,
      })),
      /*
        The twins' own paths are not addresses anyone should land on: send a
        direct visit to the address the twin serves. (Rewrites are applied
        after redirects, so this never touches a rewritten request.)
      */
      { source: '/artists/genre/:genre', destination: '/artists?genre=:genre', permanent: false },
      { source: '/artists/_search', destination: '/artists', permanent: false },
      { source: '/community/_search', destination: '/community', permanent: false },
      { source: '/community/discover/_search', destination: '/community/discover', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          /*
            Browser features the site never uses are switched off for it and
            for anything embedded in it. Location stays on for the site itself
            (Community's "near me"); camera and microphone are never asked for
            (photographs arrive through the file picker).
          */
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self), usb=(), serial=(), hid=(), midi=(), magnetometer=(), gyroscope=(), accelerometer=(), browsing-topics=()',
          },
          /*
            A content security policy limited to rules that cannot break a
            page: nobody may frame the site (as X-Frame-Options says), no
            plugins, no <base> hijacking, and any stray http:// address is
            fetched over https.
          */
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests",
          },
        ],
      },
      /*
        The redesigned pages' fonts and pictures in public/rd.

        Without these, files in public/ go out as "max-age=0, must-revalidate",
        so every visit asks again for every font and picture before drawing.
        A font never changes under the same name, so a year. A picture can be
        replaced under its name, so a day, then up to a week of using the copy
        while the browser checks in the background.
      */
      {
        source: '/rd/fonts/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/rd/img/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
    ];
  },
  /*
    Visitors who must get a page's metadata inside its <head>.

    For a page rendered at request time Next.js can send the metadata after the
    page has started streaming. That is fine for browsers, but link-preview
    crawlers read only the <head> and run no JavaScript, so for them it renders
    the whole head first. Its built-in list (the first line, as in Next.js
    16.5.1) misses some of the services the old edge middleware served
    (lib/share-preview.ts, the second line): Telegram, Instagram, Pinterest,
    Embedly, Iframely and others. This is both lists.
  */
  htmlLimitedBots: new RegExp(
    [
      /[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/
        .source,
      /Instagram|TelegramBot|Pinterest|W3C_Validator|Iframely|Embedly|nuzzel|outbrain|developers\.google\.com\/\+\/web\/snippet/
        .source,
    ].join('|'),
    'i',
  ),
};

export default nextConfig;
