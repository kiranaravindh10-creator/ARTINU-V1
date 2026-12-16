import { LOCATION_CATEGORY_LABELS, type PrintSize, type SpaceInstallation } from '@artinu/shared';
import { Link } from '@/lib/router';
import { Photo } from '@/components/ui/photo';
import { cn } from '@/lib/utils';
import { useCommunityPath } from '@/features/community/base';

/*
  A photograph in a physical frame, rendered in CSS: a moulded profile with
  light falling from the top left, a bevelled mat, the print, and the soft
  shadow a frame casts on a wall. The moulding follows what the installation
  records - walnut, oak, white - and is black otherwise, ARTINU's house frame.
*/

const MOULDINGS = {
  black: { face: 'linear-gradient(145deg, #3a332d 0%, #16120f 42%, #0b0907 100%)', edge: '#050403' },
  walnut: { face: 'linear-gradient(145deg, #7a5236 0%, #4f321f 45%, #2d1b10 100%)', edge: '#1f130b' },
  oak: { face: 'linear-gradient(145deg, #d8b98c 0%, #b48c5c 45%, #8a6a43 100%)', edge: '#6b5032' },
  white: { face: 'linear-gradient(145deg, #ffffff 0%, #ecebe7 50%, #d7d4cc 100%)', edge: '#bdb8ad' },
} as const;

export function mouldingFor(frameStyle?: string | null): keyof typeof MOULDINGS {
  const style = frameStyle?.toLowerCase() ?? '';
  // The colour named first decides: "black oak" is a black frame.
  if (/\bblack\b/.test(style)) return 'black';
  if (style.includes('walnut') || style.includes('teak') || style.includes('brown')) return 'walnut';
  if (style.includes('oak') || style.includes('natural') || style.includes('maple')) return 'oak';
  if (/\bwhite\b/.test(style) && !/white mat/.test(style)) return 'white';
  return 'black';
}

/** An A4 or A3 print's paper, in centimetres: the same shape, A3 one size up. */
export const PRINT_DIMENSIONS_CM: Record<PrintSize, { short: number; long: number }> = {
  A4: { short: 21, long: 29.7 },
  A3: { short: 29.7, long: 42 },
};

/** "A3 · 29.7 × 42 cm, portrait" - how a print is described wherever it is shown. */
export function describePrint(printSize: PrintSize | null | undefined, orientation?: string | null): string | null {
  if (!printSize) return null;
  const { short, long } = PRINT_DIMENSIONS_CM[printSize];
  const [w, h] = orientation === 'landscape' ? [long, short] : [short, long];
  return `${printSize} · ${w} × ${h} cm${orientation === 'landscape' || orientation === 'portrait' ? `, ${orientation}` : ''}`;
}

export function Frame({
  src,
  alt,
  orientation,
  frameStyle,
  printSize,
  variants,
  className,
}: {
  src: string;
  alt: string;
  orientation?: string;
  frameStyle?: string | null;
  /** With a size, the print takes the A-series shape (1 : √2) the paper has. */
  printSize?: PrintSize | null;
  variants?: Record<string, string> | null;
  className?: string;
}) {
  const moulding = MOULDINGS[mouldingFor(frameStyle)];
  const aspect = printSize
    ? orientation === 'landscape'
      ? 'aspect-[297/210]'
      : 'aspect-[210/297]'
    : orientation === 'landscape'
      ? 'aspect-[5/4]'
      : orientation === 'square'
        ? 'aspect-square'
        : 'aspect-[4/5]';
  return (
    <div
      className={cn('relative shadow-frame', className)}
      style={{
        background: moulding.face,
        padding: '4.5%',
        boxShadow: `inset 0 0 0 1px ${moulding.edge}, inset 2px 2px 3px rgb(255 255 255 / 0.18), inset -2px -2px 4px rgb(0 0 0 / 0.35), 0 22px 40px -22px rgb(20 18 15 / 0.55), 0 4px 10px -4px rgb(20 18 15 / 0.25)`,
      }}
    >
      <div
        className="bg-[#f7f4ee]"
        style={{ padding: '9%', boxShadow: 'inset 1px 1px 2px rgb(20 18 15 / 0.22), inset -1px -1px 1px rgb(255 255 255 / 0.9)' }}
      >
        <div className={cn('relative overflow-hidden', aspect)} style={{ boxShadow: '0 0 0 1px rgb(20 18 15 / 0.12)' }}>
          <Photo src={src} variants={variants} alt={alt} className="size-full" />
          {/* Glass: a faint sheen across the print. */}
          <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgb(255_255_255/0.10)_0%,rgb(255_255_255/0)_38%,rgb(255_255_255/0)_70%,rgb(255_255_255/0.05)_100%)]" />
        </div>
      </div>
    </div>
  );
}

export function fullAddress(location: SpaceInstallation['location']) {
  return [location.addressLine1, location.addressLine2, location.city, [location.state, location.pin].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

/** A framed photograph and its museum placard. */
export function InstalledFrame({ item, size = 'default', showSpace = true }: { item: SpaceInstallation; size?: 'default' | 'compact'; showSpace?: boolean }) {
  const to = useCommunityPath();
  return (
    <figure className="group flex flex-col">
      <Link to={to(`/p/${item.artwork.id}`)} className="block px-[6%] pt-[6%] transition-transform duration-500 group-hover:-translate-y-1" aria-label={`Open “${item.artwork.title}”`}>
        <Frame
          src={size === 'compact' ? item.artwork.thumbnailUrl : item.artwork.imageUrl}
          variants={item.artwork.imageVariants}
          alt={item.artwork.title}
          orientation={item.frameOrientation ?? item.artwork.orientation}
          frameStyle={item.frameStyle}
          printSize={item.printSize}
        />
      </Link>
      <figcaption className={cn('mx-auto mt-6 w-full max-w-sm rounded-sm border border-line-soft bg-surface shadow-subtle', size === 'compact' ? 'px-3 py-2.5' : 'px-4 py-3.5')}>
        <p className={cn('font-display leading-snug text-ink', size === 'compact' ? 'text-base' : 'text-lg')}>{item.artwork.title}</p>
        <p className="mt-0.5 text-[0.8125rem] text-ink-soft">
          Photographer:{' '}
          <Link to={`/artists/${item.artist.slug}`} className="font-medium text-ink hover:text-bronze">{item.artist.name}</Link>
        </p>
        {showSpace && (
          <dl className="mt-2 space-y-0.5 border-t border-line-soft pt-2 text-xs text-muted">
            <div className="flex gap-1.5">
              <dt className="shrink-0 text-subtle">Displayed at</dt>
              <dd><Link to={`/in-spaces/${item.location.slug}`} className="font-medium text-ink hover:text-bronze">{item.location.name}</Link></dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="shrink-0 text-subtle">Category</dt>
              <dd>{LOCATION_CATEGORY_LABELS[item.location.category]}</dd>
            </div>
            {size !== 'compact' && (
              <div className="flex gap-1.5">
                <dt className="shrink-0 text-subtle">Address</dt>
                <dd>{fullAddress(item.location)}</dd>
              </div>
            )}
            <div className="flex gap-1.5">
              <dt className="shrink-0 text-subtle">City</dt>
              <dd>{item.location.city}</dd>
            </div>
            {item.printSize && (
              <div className="flex gap-1.5">
                <dt className="shrink-0 text-subtle">Print</dt>
                <dd>{describePrint(item.printSize, item.frameOrientation ?? item.artwork.orientation)}</dd>
              </div>
            )}
          </dl>
        )}
      </figcaption>
    </figure>
  );
}
