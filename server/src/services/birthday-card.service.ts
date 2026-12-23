import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp, { type OverlayOptions } from 'sharp';
import satori from 'satori';
import { storeImageBuffer } from '@/services/storage.service';
import { logger } from '@/utils/logger';

/**
 * The birthday card: a picture made for one photographer, shown inside their
 * birthday email and sized for an Instagram post (4:5, 1080 x 1350).
 *
 * A loud, happy poster rather than a formal card: big "HAPPY BIRTHDAY", their
 * name handwritten, a few lines from the team, a hand-drawn camera and an arrow
 * pointing at them, and their profile photograph stuck on like a print with a
 * strip of tape, over a faded copy of itself. "Best wishes" runs off the bottom.
 *
 * Colours are ARTINU's own (ink, paper, bright gold, deep gold) and the logo is
 * the real wordmark. Someone without a profile photograph gets the alternate:
 * the same poster with a gold print carrying their initial in place of a photo.
 *
 * Everything here is best effort. If the card cannot be made, the birthday
 * email still goes, just without it: a missing picture is a small loss, a
 * missing birthday wish is not.
 */

const WIDTH = 1080;
const HEIGHT = 1350;

// ARTINU brand colours, as on the website.
const INK = '#1e150f';
const PAPER = '#f9f9f8';
const GOLD = '#f2cf3a';
const GOLD_TEXT = '#745f00';

// The stuck-on print: photo size, white border, tilt and where it lands.
const PRINT_W = 440;
const PRINT_H = 550;
const PRINT_BORDER = 18;
const PRINT_TILT = 4;
const PRINT_CENTRE = { x: 800, y: 770 };

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

let fontsCache: Parameters<typeof satori>[1]['fonts'] | null = null;
let logoCache: string | null = null;

function fonts() {
  if (fontsCache) return fontsCache;
  const font = (pkg: string, file: string) => readFileSync(require.resolve(`${pkg}/files/${file}`));
  fontsCache = [
    { name: 'Shoulders', data: font('@fontsource/big-shoulders-display', 'big-shoulders-display-latin-900-normal.woff'), weight: 900, style: 'normal' },
    { name: 'Hand', data: font('@fontsource/nothing-you-could-do', 'nothing-you-could-do-latin-400-normal.woff'), weight: 400, style: 'normal' },
    { name: 'Familjen', data: font('@fontsource/familjen-grotesk', 'familjen-grotesk-latin-500-normal.woff'), weight: 500, style: 'normal' },
    { name: 'Brygada', data: font('@fontsource/brygada-1918', 'brygada-1918-latin-500-italic.woff'), weight: 500, style: 'italic' },
  ];
  return fontsCache;
}

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

function logo(): string {
  if (logoCache) return logoCache;
  const svg = readFileSync(path.join(here, '../assets/artinu-wordmark.svg'), 'utf8').replace('fill="#111"', `fill="${INK}"`);
  logoCache = svgUri(svg);
  return logoCache;
}

/* Hand-drawn bits. Drawn as wobbly strokes on purpose; nothing here is a stock icon. */

const CAMERA = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <g fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M144 98 C 176 92, 206 116, 205 146 C 204 176, 180 196, 150 195 C 120 194, 98 172, 99 143 C 100 116, 122 97, 152 100" fill="${GOLD}" stroke="none" transform="translate(7 6)"/>
    <path d="M30 82 C 28 73, 36 67, 47 67 L 95 66 L 109 44 C 112 39, 117 37, 123 37 L 181 38 C 187 38, 191 41, 194 46 L 207 66 L 262 68 C 272 69, 278 75, 277 85 L 275 192 C 275 202, 268 208, 258 208 L 48 209 C 38 209, 31 202, 31 192 Z"/>
    <path d="M146 92 C 180 89, 206 114, 205 144 C 204 174, 180 196, 150 195 C 120 194, 98 172, 99 143 C 100 116, 120 94, 154 95"/>
    <path d="M150 117 C 166 116, 178 129, 178 145 C 178 160, 166 171, 150 171 C 134 171, 122 159, 123 144 C 123 129, 135 118, 152 119"/>
    <path d="M139 133 C 141 128, 146 126, 151 127"/>
    <path d="M66 66 L 68 52 L 88 51 L 90 65"/>
    <path d="M226 86 L 254 85 L 255 104 L 227 105 Z" fill="${GOLD}"/>
    <path d="M286 40 L 300 24"/><path d="M292 58 L 312 55"/><path d="M270 30 L 272 12"/>
  </g>
</svg>`);

const ARROW = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 210" width="260" height="210">
  <g fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M8 46 C 58 14, 122 22, 142 62 C 158 94, 124 122, 104 98 C 86 76, 118 50, 160 70 C 200 90, 222 132, 238 176"/>
    <path d="M208 164 L 239 178 L 247 145"/>
  </g>
</svg>`);

const HIGHLIGHT = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 40" width="400" height="40">
  <path d="M8 26 C 90 16, 220 22, 392 12" fill="none" stroke="${GOLD}" stroke-width="20" stroke-linecap="round" opacity="0.85"/>
</svg>`);

/** Fetches their profile photograph. Null when there is none or it cannot be read. */
async function loadPhoto(url: string | null | undefined): Promise<Buffer | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return null;
    const source = Buffer.from(await response.arrayBuffer());
    // Normalise once: upright and a sensible size for everything after.
    return await sharp(source)
      .rotate()
      .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch (error) {
    logger.warn(`Birthday card: could not load ${url} - ${(error as Error).message}`);
    return null;
  }
}

/** A large, pale, greyed copy of the photograph behind the type, top right. */
async function fadedBackdrop(photo: Buffer): Promise<OverlayOptions> {
  const w = 760;
  const h = 860;
  const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs>
      <linearGradient id="x" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.45" stop-color="#fff" stop-opacity="1"/></linearGradient>
      <linearGradient id="y" x1="0" y1="0" x2="0" y2="1"><stop offset="0.6" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="m"><rect width="100%" height="100%" fill="url(#x)"/></mask>
    </defs>
    <rect width="100%" height="100%" fill="url(#y)" mask="url(#m)" opacity="0.13"/>
  </svg>`);
  const input = await sharp(photo)
    .resize(w, h, { fit: 'cover', position: sharp.strategy.attention })
    .greyscale()
    .ensureAlpha()
    .composite([{ input: fade, blend: 'dest-in' }])
    .png()
    .toBuffer();
  return { input, left: WIDTH - w, top: 0 };
}

/**
 * The print, stuck on at a slight angle with gold tape, and the soft shadow it
 * casts. Its face is their photograph or, for the alternate, a gold card with
 * their initial.
 */
async function stuckPrint(photo: Buffer | null, initial: string): Promise<OverlayOptions[]> {
  const outerW = PRINT_W + PRINT_BORDER * 2;
  const outerH = PRINT_H + PRINT_BORDER * 2;

  let face: Buffer;
  if (photo) {
    face = await sharp(photo).resize(PRINT_W, PRINT_H, { fit: 'cover', position: sharp.strategy.attention }).png().toBuffer();
  } else {
    const svg = await satori(
      el(
        'div',
        { width: PRINT_W, height: PRINT_H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: INK },
        [
          el('div', { display: 'flex', fontFamily: 'Brygada', fontStyle: 'italic', fontWeight: 500, fontSize: 330, lineHeight: 1, color: GOLD }, initial),
          el('div', { display: 'flex', marginTop: 14, fontFamily: 'Hand', fontSize: 34, color: PAPER }, 'one of our photographers'),
        ],
      ) as never,
      { width: PRINT_W, height: PRINT_H, fonts: fonts() },
    );
    face = await sharp(Buffer.from(svg)).png().toBuffer();
  }

  // White border with softly rounded corners, like a printed photograph.
  const card = await sharp({ create: { width: outerW, height: outerH, channels: 4, background: '#ffffff' } })
    .composite([
      { input: face, left: PRINT_BORDER, top: PRINT_BORDER },
      {
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${outerW}" height="${outerH}"><rect width="${outerW}" height="${outerH}" rx="14" fill="#fff"/></svg>`),
        blend: 'dest-in',
      },
    ])
    .png()
    .toBuffer();

  // Gold tape across the top edge.
  const tape = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${outerW}" height="${outerH}">
    <rect x="${outerW / 2 - 85}" y="-16" width="170" height="52" fill="${GOLD}" opacity="0.88" transform="rotate(-6 ${outerW / 2} 10)"/>
  </svg>`);
  const taped = await sharp(card).composite([{ input: tape }]).png().toBuffer();

  const rotated = await sharp(taped).rotate(PRINT_TILT, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const meta = await sharp(rotated).metadata();
  const rw = meta.width ?? outerW;
  const rh = meta.height ?? outerH;

  // The shadow: the same silhouette, darkened, blurred and dropped a little.
  const pad = 60;
  const shadow = await sharp(rotated)
    .ensureAlpha()
    .linear([0, 0, 0, 0.35], [30, 21, 15, 0])
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .blur(22)
    .png()
    .toBuffer();

  const left = Math.round(PRINT_CENTRE.x - rw / 2);
  const top = Math.round(PRINT_CENTRE.y - rh / 2);
  return [
    { input: shadow, left: left - pad + 6, top: top - pad + 22 },
    { input: rotated, left, top },
  ];
}

type Node = { type: string; props: Record<string, unknown> };
function el(type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): Node {
  return { type, props: { style, children, ...extra } };
}

/** Only names the bundled Latin type can draw; anything else is left off rather than shown as boxes. */
const drawable = (text: string) => /^[\p{Script=Latin}\s.'’-]+$/u.test(text);

export interface BirthdayCardInput {
  userId: string;
  firstName: string;
  fullName?: string | null;
  avatarUrl?: string | null;
  /** The day being celebrated, already in ARTINU's timezone. */
  date: Date;
}

/** Draws the card. Exported so it can be previewed without storing anything. */
export async function renderBirthdayCard(input: BirthdayCardInput, photo: Buffer | null): Promise<Buffer> {
  const first = input.firstName !== 'there' && drawable(input.firstName) ? input.firstName : '';
  const fallbackName = input.fullName && drawable(input.fullName) ? input.fullName.trim() : '';
  const initial = (first || fallbackName || 'A').charAt(0).toUpperCase();

  // The handwritten name has about 430px before the edge; long names write smaller.
  const nameText = first ? `[ ${first} ]` : '[ you ]';
  const nameSize = Math.max(44, Math.min(80, Math.floor(430 / (nameText.length * 0.6))));

  const type = el('div', { width: WIDTH, height: HEIGHT, display: 'flex', position: 'relative', color: INK }, [
    el('img', { position: 'absolute', left: 68, top: 66 }, undefined, { src: logo(), width: 176, height: 33 }),
    el(
      'div',
      { position: 'absolute', left: 62, top: 132, display: 'flex', flexDirection: 'column', fontFamily: 'Shoulders', fontWeight: 900, fontSize: 142, lineHeight: 0.86, letterSpacing: -1 },
      [el('div', { display: 'flex' }, 'HAPPY'), el('div', { display: 'flex' }, 'BIRTHDAY')],
    ),

    // Their name, handwritten and highlighted, and a few words from us.
    el('img', { position: 'absolute', left: 596, top: 216 }, undefined, { src: HIGHLIGHT, width: 384, height: 38 }),
    el(
      'div',
      { position: 'absolute', left: 598, top: 124, height: 100, display: 'flex', alignItems: 'flex-end', fontFamily: 'Hand', fontSize: nameSize, color: GOLD_TEXT },
      nameText,
    ),
    el(
      'div',
      { position: 'absolute', left: 604, top: 292, width: 412, display: 'flex', fontFamily: 'Familjen', fontWeight: 500, fontSize: 26, lineHeight: 1.4 },
      'Thank you for filling café walls with the way you see the world. Wishing you great light, new roads and your best year yet.',
    ),

    el('img', { position: 'absolute', left: 56, top: 510 }, undefined, { src: CAMERA, width: 300, height: 225 }),
    el('img', { position: 'absolute', left: 336, top: 530 }, undefined, { src: ARROW, width: 230, height: 186 }),

    // "Best" tucked under the print, "wishes" clear of it across the bottom.
    el(
      'div',
      { position: 'absolute', left: 44, top: 790, display: 'flex', flexDirection: 'column', fontFamily: 'Shoulders', fontWeight: 900, fontSize: 290, lineHeight: 0.9, letterSpacing: -3 },
      [el('div', { display: 'flex' }, 'Best'), el('div', { display: 'flex' }, 'wishes')],
    ),
  ]);

  const svg = await satori(type as never, { width: WIDTH, height: HEIGHT, fonts: fonts() });
  const typeLayer = await sharp(Buffer.from(svg)).png().toBuffer();

  const layers: OverlayOptions[] = [];
  if (photo) layers.push(await fadedBackdrop(photo));
  layers.push({ input: typeLayer });
  layers.push(...(await stuckPrint(photo, initial)));

  return sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: PAPER } })
    .composite(layers)
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

/**
 * Makes and stores the card, returning its public address for the email.
 * Never throws: on any failure the answer is null and the email goes without it.
 */
export async function createBirthdayCard(
  input: BirthdayCardInput,
): Promise<{ url: string; width: number; height: number } | null> {
  try {
    const photo = await loadPhoto(input.avatarUrl);
    const jpeg = await renderBirthdayCard(input, photo);
    const stored = await storeImageBuffer(jpeg, 'image/jpeg', 'profiles', `birthday-card-${input.firstName}`);
    return { url: stored.url, width: WIDTH, height: HEIGHT };
  } catch (error) {
    logger.error(`Birthday card for ${input.userId} could not be made - sending the email without it`, error);
    return null;
  }
}
