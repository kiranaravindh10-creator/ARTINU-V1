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
  /*
    Vite's dev and preview servers proxied /api and /uploads to the API. That
    proxy never existed on Vercel, where the client calls the API by its own
    address. So these rewrites run everywhere except Vercel - same as before.
  */
  async rewrites() {
    if (process.env.VERCEL) return [];
    const target = (clientEnv.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/api\/?$/, '');
    return {
      beforeFiles: [
        { source: '/api/:path*', destination: `${target}/api/:path*` },
        { source: '/uploads/:path*', destination: `${target}/uploads/:path*` },
      ],
    };
  },
  /*
    vercel.json's redirects and security headers, so the Next.js server behaves
    the same wherever it runs, locally included. When the Vercel project is
    switched to Next.js (migration stage 5) vercel.json drops its copies.
  */
  async redirects() {
    return ['siya', 'ayush', 'kiran', 'oum', 'alen'].map((name) => ({
      source: `/artists/${name}.html`,
      destination: '/',
      permanent: true,
    }));
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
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
