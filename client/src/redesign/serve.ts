import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { GA_SCRIPT } from '@/lib/google-analytics';
import { buildPageHead } from '@/lib/page-head';
import { withLiveGallery } from '@/redesign/live-gallery';

/*
  The motion-graphics redesign of the public pages (Home, About, Spaces,
  Artists, Gallery).

  Each page is the designed document itself, served whole by a route handler
  and prerendered at build time, so what a visitor gets is exactly what was
  designed: its own navigation, footer, styles and motion scripts, with none
  of the app shell around it. Its assets are in public/rd.

  The <head> keeps the page's search and share tags: the same title,
  description, canonical URL, Open Graph, Twitter and structured data that
  buildPageHead gives the page it replaced (see lib/page-head.tsx), written
  where the designed document had its <title> (the <!--RD_HEAD--> marker).
*/

export type RedesignPage = 'home' | 'about' | 'spaces' | 'artists' | 'gallery';

const esc = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const meta = (attr: 'name' | 'property', key: string, value: unknown) =>
  value === undefined || value === null || value === '' ? '' : `<meta ${attr}="${key}" content="${esc(String(value))}">`;

function first<T>(value: T | T[] | undefined): T | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function headTags(pathname: string): string {
  const { metadata, jsonLd } = buildPageHead(pathname);
  const m = metadata as Metadata & {
    openGraph?: Record<string, unknown> & { images?: unknown };
    twitter?: Record<string, unknown> & { images?: unknown };
  };
  const tags: string[] = [];
  const title = typeof m.title === 'string' ? m.title : '';
  tags.push(`<title>${esc(title)}</title>`);
  tags.push(meta('name', 'description', m.description));
  const canonical = (m.alternates?.canonical as string | undefined) ?? '';
  if (canonical) tags.push(`<link rel="canonical" href="${esc(canonical)}">`);
  for (const [key, value] of Object.entries((m.other ?? {}) as Record<string, string>)) tags.push(meta('name', key, value));

  const og = m.openGraph ?? {};
  tags.push(meta('property', 'og:title', og.title));
  tags.push(meta('property', 'og:description', og.description));
  tags.push(meta('property', 'og:url', og.url));
  tags.push(meta('property', 'og:site_name', og.siteName));
  tags.push(meta('property', 'og:locale', og.locale));
  tags.push(meta('property', 'og:type', og.type));
  const ogImage = first(og.images as Array<Record<string, unknown>> | undefined);
  if (ogImage) {
    tags.push(meta('property', 'og:image', ogImage.url));
    tags.push(meta('property', 'og:image:width', ogImage.width));
    tags.push(meta('property', 'og:image:height', ogImage.height));
    tags.push(meta('property', 'og:image:alt', ogImage.alt));
  }

  const tw = m.twitter ?? {};
  tags.push(meta('name', 'twitter:card', tw.card));
  tags.push(meta('name', 'twitter:title', tw.title));
  tags.push(meta('name', 'twitter:description', tw.description));
  const twImage = first(tw.images as Array<Record<string, unknown>> | undefined);
  if (twImage) {
    tags.push(meta('name', 'twitter:image', twImage.url));
    tags.push(meta('name', 'twitter:image:alt', twImage.alt));
  }

  for (const block of jsonLd) {
    tags.push(`<script type="application/ld+json">${JSON.stringify(block).replace(/</g, '\\u003c')}</script>`);
  }

  tags.push(
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg">',
    '<link rel="shortcut icon" type="image/x-icon" href="/favicon.ico">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    '<meta name="theme-color" content="#14120f">',
    `<script>${GA_SCRIPT}</script>`,
  );
  return tags.filter(Boolean).join('\n');
}

const decode = (value: string) =>
  value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

/*
  A page's questions and answers (its <section id="faq">) as FAQPage
  structured data, read from the page itself so the two can never disagree.
  Search engines and AI assistants use it to understand and quote the answers.
*/
function faqJsonLd(html: string): string {
  const start = html.indexOf('<section id="faq"');
  if (start < 0) return '';
  const section = html.slice(start, html.indexOf('</section>', start));
  const entries = [...section.matchAll(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map(([, question, answer]) => ({ question: decode(question), answer: decode(answer) }))
    .filter((entry) => entry.question && entry.answer);
  if (!entries.length) return '';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: entries.map((entry) => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: { '@type': 'Answer', text: entry.answer },
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

function renderRedesign(page: RedesignPage, pathname: string): string {
  const file = path.join(process.cwd(), 'src', 'redesign', 'pages', `${page}.html`);
  const html = readFileSync(file, 'utf8');
  // A function, so a "$" in the head (analytics, structured data) is never read as a replacement pattern.
  return html.replace('<!--RD_HEAD-->', () => `${headTags(pathname)}\n${faqJsonLd(html)}`);
}

const respond = (html: string) =>
  new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });

export function serveRedesign(page: RedesignPage, pathname: string): Response {
  return respond(renderRedesign(page, pathname));
}

/** The Gallery, with every published photograph added to the designed 25 (see live-gallery.ts). */
export async function serveLiveGallery(): Promise<Response> {
  const { html, live } = await withLiveGallery(renderRedesign('gallery', '/gallery'));
  // A background refresh that cannot reach the catalogue (the API asleep or
  // down) fails on purpose: Next.js then keeps serving the last good page and
  // tries again on the next visit, instead of replacing every photograph with
  // the designed 25. Only the build, which has no earlier page, takes the
  // designed one.
  if (!live && process.env.NEXT_PHASE !== 'phase-production-build' && process.env.VERCEL) {
    throw new Error('Gallery: the catalogue could not be read; keeping the last good page.');
  }
  return respond(html);
}
