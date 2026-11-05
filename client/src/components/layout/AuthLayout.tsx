import { DEFAULT_SIGNIN_SETTINGS, type ImageVariants, type SigninPagePublic } from '@artinu/shared';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import * as React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import { Photo } from '@/components/ui/photo';
import { cn } from '@/lib/utils';
import { SIGNIN_PAGE_KEY, signinPageService } from '@/services/signin-page.service';

/**
 * Console's preview renders the real auth page with unsaved choices in place of
 * the live ones, and the form made inert so nothing can be submitted from it.
 */
export const SigninPreviewContext = React.createContext<{ page: SigninPagePublic; startAt?: string } | null>(null);

/**
 * The live sign-in photography, curated in Console → Sign-in Page Manager.
 * Decoration, so a failure is quiet: null means "use the brand image", where
 * the shared query cache would otherwise toast it across the sign-in page.
 */
function useSigninPage(): SigninPagePublic | null | undefined {
  const preview = React.useContext(SigninPreviewContext);
  const { data } = useQuery({
    queryKey: SIGNIN_PAGE_KEY,
    queryFn: () => signinPageService.page().catch(() => null),
    staleTime: 5 * 60_000,
    enabled: !preview,
  });
  return preview ? preview.page : data;
}

/**
 * The shell behind every auth route, in layers: a full-screen ARTINU
 * photograph, softened and darkened; ONE large rounded ivory container floating
 * on it; the form on the left; a carousel of ARTINU photographs filling the
 * right. The container owns the corners, the clipping and the shadow, and the
 * carousel runs flush to its top, right and bottom edges - so the photograph's
 * outer corners are the container's own, and the two halves read as one piece.
 *
 * From a tablet up the container is exactly the screen less its margin
 * (`--auth-gap`, globals.css): the page itself never scrolls, and a long form -
 * registration - scrolls inside its own half. On a phone the carousel becomes a
 * cropped header carrying the logo, the form stays the focus, and the page
 * scrolls as usual.
 *
 * `.auth-form` (globals.css) re-tints the shared fields and buttons inside the
 * form panel only, so Input and Button themselves are untouched.
 */
export function AuthSplit({
  image,
  imageAlt,
  side = 'right',
  children,
  footnote,
  className,
}: {
  image: string;
  imageAlt: string;
  side?: 'left' | 'right';
  children: React.ReactNode;
  footnote?: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const preview = React.useContext(SigninPreviewContext);
  const page = useSigninPage();

  return (
    <div className={cn('auth-shell relative isolate min-h-dvh p-(--auth-gap)', className)}>
      <AuthBackdrop page={page} fallback={image} />

      <div
        className={cn(
          'mx-auto grid max-w-[1560px] overflow-hidden rounded-[1.75rem] bg-surface shadow-[0_2px_8px_rgb(0_0_0/0.18),0_40px_120px_-30px_rgb(0_0_0/0.7)] ring-1 ring-white/15 lg:rounded-4xl',
          'min-h-[calc(100dvh-2*var(--auth-gap))] md:h-[calc(100dvh-2*var(--auth-gap))] md:min-h-0',
          side === 'right'
            ? 'md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
            : 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
        )}
      >
        <section
          inert={preview ? true : undefined}
          className={cn(
            'auth-form flex min-w-0 flex-col px-5 pb-8 pt-7 sm:px-10 md:min-h-0 md:overflow-y-auto md:px-8 md:py-8 md:[scrollbar-width:thin] lg:px-12 short:md:py-5',
            side === 'left' && 'md:order-2',
          )}
        >
          <div className="hidden shrink-0 md:block">
            <Logo />
          </div>
          {/* `my-auto`, not `justify-center`: centred when it fits, and when a long form does not, it scrolls from its top instead of losing it. */}
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="my-auto w-full md:py-6 short:md:py-3"
          >
            {children}
          </motion.div>
          {footnote}
        </section>

        <AuthGallery
          page={page}
          fallback={image}
          fallbackAlt={imageAlt}
          startAt={preview ? (preview.startAt ?? null) : undefined}
          className={cn('order-first', side === 'left' ? 'md:order-1' : 'md:order-none')}
        />
      </div>
    </div>
  );
}

// ── The background ───────────────────────────────────────────────────────────

/**
 * The photograph behind the whole page - a real ARTINU photograph chosen in
 * Console, or the gallery's when none is - softened and darkened so the form
 * keeps its contrast. Blurred, it does not need full resolution, so it asks for
 * a file half the screen's width.
 */
function AuthBackdrop({ page, fallback }: { page: SigninPagePublic | null | undefined; fallback: string }) {
  const background = page?.background ?? null;
  // Nothing until the page knows what to show, then the chosen photograph,
  // or the page's own brand image if the API could not be reached.
  const src = page === undefined ? null : (background?.imageUrl ?? fallback);
  const overlay = background?.overlay ?? DEFAULT_SIGNIN_SETTINGS.overlay;
  const blur = background?.blur ?? DEFAULT_SIGNIN_SETTINGS.blur;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink">
      {src && (
        <div className="absolute inset-0 scale-110" style={{ filter: blur ? `blur(${blur}px)` : undefined }}>
          <Photo
            key={src}
            src={src}
            variants={background?.imageVariants}
            alt=""
            hero
            priority
            sizes={blur >= 4 ? '50vw' : '100vw'}
            tone="bg-ink"
            className="size-full"
          />
        </div>
      )}
      <div className="absolute inset-0" style={{ backgroundColor: `rgb(12 10 8 / ${overlay / 100})` }} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(12_10_8/0)_40%,rgb(12_10_8/0.35)_100%)]" />
    </div>
  );
}

// ── The carousel ─────────────────────────────────────────────────────────────

interface Slide {
  key: string;
  src: string;
  alt: string;
  variants?: ImageVariants | null;
  title?: string;
  artist?: string | null;
  location?: string | null;
  caption?: string | null;
}

const PLAYBACK_DEFAULTS: SigninPagePublic['settings'] = {
  intervalMs: DEFAULT_SIGNIN_SETTINGS.intervalSeconds * 1000,
  autoplay: DEFAULT_SIGNIN_SETTINGS.autoplay,
  pauseOnHover: DEFAULT_SIGNIN_SETTINGS.pauseOnHover,
  transition: DEFAULT_SIGNIN_SETTINGS.transition,
};
/** How long to wait for real photographs before showing the brand image. */
const BRAND_IMAGE_AFTER_MS = 1200;
/*
  From a tablet up the panel is about a screen tall, and a landscape photograph
  covering it is drawn ~1.5 times as wide as it is tall - wider than the column.
  Sizing by the column fetched a file half the width needed, upscaled and soft.
*/
const PANEL_SIZES = '(min-width: 768px) 150vh, 100vw';
const SWIPE_PX = 40;
const MAX_DOTS = 8;

/*
  Kept outside React so that moving between sign-in, registration and recovery
  - each its own page with its own shell - carries on with the same photograph
  instead of starting the rotation again.
*/
let lastShown: string | null = null;

const withKey = (keys: ReadonlySet<string>, key: string) => (keys.has(key) ? keys : new Set(keys).add(key));

const slideMotion = {
  enter: (direction: number) => ({ opacity: 0, x: `${direction * 8}%` }),
  centre: { opacity: 1, x: '0%' },
  exit: (direction: number) => ({ opacity: 0, x: `${direction * -8}%` }),
};
const fadeMotion = { enter: { opacity: 0 }, centre: { opacity: 1 }, exit: { opacity: 0 } };

function AuthGallery({
  page,
  fallback,
  fallbackAlt,
  startAt,
  className,
}: {
  page: SigninPagePublic | null | undefined;
  fallback: string;
  fallbackAlt: string;
  /** Set by Console's preview: where to start, and not to touch the live rotation's place. */
  startAt?: string | null;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const previewing = startAt !== undefined;
  const settings = page?.settings ?? PLAYBACK_DEFAULTS;

  const [waited, setWaited] = React.useState(false);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), BRAND_IMAGE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // A caption waits for its photograph, and a photograph that will not load is
  // skipped rather than shown broken across half the page.
  const [loaded, setLoaded] = React.useState<ReadonlySet<string>>(() => new Set());
  const [failed, setFailed] = React.useState<ReadonlySet<string>>(() => new Set());

  const slides = React.useMemo<Slide[]>(() => {
    const live = (page?.slides ?? [])
      .filter((slide) => !failed.has(slide.key))
      .map((slide) => ({
        key: slide.key,
        src: slide.imageUrl,
        alt: slide.photographer ? `${slide.title} by ${slide.photographer}` : slide.title,
        variants: slide.imageVariants,
        title: slide.title,
        artist: slide.photographer,
        location: slide.location,
        caption: slide.caption,
      }));
    if (live.length) return live;
    return page !== undefined || waited ? [{ key: `brand:${fallback}`, src: fallback, alt: fallbackAlt }] : [];
  }, [page, waited, failed, fallback, fallbackAlt]);

  const [currentKey, setCurrentKey] = React.useState<string | null>(previewing ? startAt : lastShown);
  const [direction, setDirection] = React.useState(1);
  const index = Math.max(0, slides.findIndex((slide) => slide.key === currentKey));
  const slide = slides[index];
  const next = slides.length > 1 ? slides[(index + 1) % slides.length] : undefined;

  React.useEffect(() => {
    if (slide && !previewing) lastShown = slide.key;
  }, [slide, previewing]);

  const go = React.useCallback(
    (to: number, towards: number) => {
      if (slides.length < 2) return;
      setDirection(towards);
      setCurrentKey(slides[(to + slides.length) % slides.length]!.key);
    },
    [slides],
  );

  // Paused while the pointer rests on the carousel (when the CEO has kept that
  // on), while a keyboard user is inside it, and while the tab is hidden.
  const [hovered, setHovered] = React.useState(false);
  const [keyboardFocus, setKeyboardFocus] = React.useState(false);
  const [hidden, setHidden] = React.useState(() => typeof document !== 'undefined' && document.hidden);
  React.useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
  const autoplay = settings.autoplay && !reduceMotion && slides.length > 1;
  const playing = autoplay && !((settings.pauseOnHover && hovered) || keyboardFocus || hidden);

  /*
    The time left on the current photograph survives a pause, so resuming
    finishes the interval instead of starting it again - and the progress bar,
    which pauses with it, stays honest. A new photograph starts a full interval.
  */
  const remaining = React.useRef(settings.intervalMs);
  React.useEffect(() => {
    remaining.current = settings.intervalMs;
  }, [slide?.key, settings.intervalMs]);
  React.useEffect(() => {
    if (!playing) return;
    const started = performance.now();
    const timer = window.setTimeout(() => go(index + 1, 1), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - started));
    };
  }, [playing, index, go]);

  const swipeFrom = React.useRef<number | null>(null);
  const motionSet = settings.transition === 'slide' && !reduceMotion ? slideMotion : fadeMotion;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Photographs from the ARTINU gallery"
      onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDown={(event) => {
        swipeFrom.current = event.pointerType === 'mouse' ? null : event.clientX;
      }}
      onPointerUp={(event) => {
        if (swipeFrom.current === null) return;
        const moved = event.clientX - swipeFrom.current;
        swipeFrom.current = null;
        if (Math.abs(moved) >= SWIPE_PX) go(index + (moved < 0 ? 1 : -1), moved < 0 ? 1 : -1);
      }}
      onFocus={(event) => setKeyboardFocus(event.target.matches(':focus-visible'))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setKeyboardFocus(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') go(index + 1, 1);
        if (event.key === 'ArrowLeft') go(index - 1, -1);
      }}
      className={cn(
        // No corners or height of its own: it fills its half of the container,
        // which rounds and clips it. A cropped header on a phone.
        'group/carousel relative h-48 touch-pan-y overflow-hidden bg-ink-soft sm:h-60 md:h-auto',
        className,
      )}
    >
      <AnimatePresence initial={false} custom={direction}>
        {slide && (
          <motion.div
            key={slide.key}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${slides.length}`}
            className="absolute inset-0"
            custom={direction}
            variants={motionSet}
            initial="enter"
            animate="centre"
            exit="exit"
            transition={{ duration: reduceMotion ? 0 : settings.transition === 'slide' ? 0.8 : 1.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.div
              className="size-full"
              initial={reduceMotion ? false : { scale: 1.06 }}
              animate={{ scale: 1 }}
              transition={{ duration: settings.intervalMs / 1000 + 2, ease: 'easeOut' }}
            >
              <Photo
                src={slide.src}
                variants={slide.variants}
                alt={slide.alt}
                hero
                priority
                sizes={PANEL_SIZES}
                tone="bg-ink-soft"
                className="size-full"
                onNaturalSize={() => setLoaded((current) => withKey(current, slide.key))}
                onError={() => setFailed((current) => withKey(current, slide.key))}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Only the next photograph is fetched ahead; the rest wait their turn. */}
      {next && (
        <Photo
          key={`preload:${next.key}`}
          src={next.src}
          variants={next.variants}
          alt=""
          aria-hidden
          hero
          sizes={PANEL_SIZES}
          loading="eager"
          className="invisible absolute inset-0"
          onNaturalSize={() => setLoaded((current) => withKey(current, next.key))}
          onError={() => setFailed((current) => withKey(current, next.key))}
        />
      )}

      {/* Shade at both ends, so the glass and the type stay legible on any photograph. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(20_18_15/0.34)_0%,rgb(20_18_15/0)_30%,rgb(20_18_15/0)_52%,rgb(20_18_15/0.6)_100%)]"
      />

      <div className="absolute left-4 top-4 md:hidden">
        <Logo invert size="small" />
      </div>
      <p className="absolute left-5 top-5 hidden items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs text-white backdrop-blur-md lg:inline-flex lg:left-6 lg:top-6">
        <span aria-hidden className="size-1.5 rounded-full bg-bronze-light" />
        Spaces, stories, and souls.
      </p>

      <div aria-live={playing ? 'off' : 'polite'}>
        <AnimatePresence mode="wait" initial={false}>
          {slide && loaded.has(slide.key) && (
            <motion.div
              key={slide.key}
              initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="absolute bottom-3 left-3 max-w-[min(24rem,calc(100%-1.5rem))] rounded-2xl border border-white/20 bg-[rgb(20_18_15/0.3)] px-4 py-3 text-white backdrop-blur-xl sm:bottom-5 sm:left-5 md:max-w-[min(24rem,calc(100%-2.5rem))] lg:max-w-[min(24rem,calc(100%-13rem))] md:px-5 md:py-4 lg:bottom-6 lg:left-6"
            >
              {slide.title ? (
                <>
                  <p className="hidden font-label text-[0.625rem] uppercase tracking-[0.18em] text-white/70 md:block">
                    From the ARTINU gallery
                  </p>
                  <p className="truncate font-display text-base leading-snug md:mt-1.5 md:text-[1.375rem]">{slide.title}</p>
                  {slide.artist && <p className="truncate text-xs text-white/80 md:mt-0.5 md:text-sm">by {slide.artist}</p>}
                  {slide.caption && (
                    // The wrapper hides it on a phone: `block` on the paragraph itself would undo the clamp.
                    <div className="mt-2 hidden md:block">
                      <p className="line-clamp-2 text-[0.8125rem] leading-relaxed text-white/85">{slide.caption}</p>
                    </div>
                  )}
                  {slide.location && (
                    <p className="mt-2.5 hidden items-center gap-1.5 text-xs text-white/75 md:flex">
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">Captured in {slide.location}</span>
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="hidden font-label text-[0.625rem] uppercase tracking-[0.18em] text-white/70 md:block">
                    Curated by ARTINU
                  </p>
                  <p className="font-display text-base leading-snug md:mt-1.5 md:text-[1.375rem]">
                    Discover the world through another lens.
                  </p>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {slides.length > 1 && (
        <div className="absolute right-3 top-3 flex items-center gap-1 md:right-5 md:top-5 md:gap-2 lg:bottom-7 lg:right-7 lg:top-auto">
          <CarouselArrow label="Previous photograph" onClick={() => go(index - 1, -1)}>
            <ChevronLeft />
          </CarouselArrow>
          {slides.length <= MAX_DOTS ? (
            <div className="flex items-center gap-1.5 px-1">
              {slides.map((item, position) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => go(position, position >= index ? 1 : -1)}
                  aria-label={`Show photograph ${position + 1} of ${slides.length}`}
                  aria-current={position === index || undefined}
                  className={cn(
                    'relative h-1 overflow-hidden rounded-full transition-all duration-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70',
                    position === index ? 'w-7 bg-white/40' : 'w-2.5 bg-white/45 hover:bg-white/75',
                  )}
                >
                  {position === index && <ProgressFill slideKey={item.key} intervalMs={settings.intervalMs} autoplay={autoplay} playing={playing} />}
                </button>
              ))}
            </div>
          ) : (
            // A long carousel gets a counter; a row of two dozen dots would run into the caption.
            <div className="flex items-center gap-2 px-1 text-xs tabular-nums text-white">
              <span>
                {index + 1} / {slides.length}
              </span>
              <span className="relative h-1 w-8 overflow-hidden rounded-full bg-white/40">
                {slide && <ProgressFill slideKey={slide.key} intervalMs={settings.intervalMs} autoplay={autoplay} playing={playing} />}
              </span>
            </div>
          )}
          <CarouselArrow label="Next photograph" onClick={() => go(index + 1, 1)}>
            <ChevronRight />
          </CarouselArrow>
        </div>
      )}
    </section>
  );
}

/** How long the current photograph has left - it fills, and pauses with the carousel. */
function ProgressFill({ slideKey, intervalMs, autoplay, playing }: { slideKey: string; intervalMs: number; autoplay: boolean; playing: boolean }) {
  return (
    <span
      key={`${slideKey}:${intervalMs}`}
      aria-hidden
      className={cn('absolute inset-0 origin-left rounded-full bg-white', autoplay && 'auth-carousel-progress')}
      style={autoplay ? { animationDuration: `${intervalMs}ms`, animationPlayState: playing ? 'running' : 'paused' } : undefined}
    />
  );
}

function CarouselArrow({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="hidden size-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 md:flex [&_svg]:size-4"
    >
      {children}
    </button>
  );
}

// ── Form pieces ──────────────────────────────────────────────────────────────

/**
 * The form block used for sign-in, OTP and each registration step - flat on the
 * form panel rather than boxed. `step` renders the "Step 2 of 4" marker from the
 * registration flow; a page that sets its own heading leaves `title` out.
 */
export function AuthCard({
  title,
  description,
  children,
  onBack,
  step,
  footer,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  onBack?: () => void;
  step?: { current: number; total: number };
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mx-auto w-full max-w-md', className)}>
      {(onBack || step) && (
        <div className="mb-6 flex items-center justify-between gap-4">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-[0.8125rem] text-muted transition-colors hover:text-ink"
            >
              <span aria-hidden>←</span> Back
            </button>
          ) : (
            <span />
          )}
          {step && (
            <span className="font-label text-[0.6875rem] uppercase tracking-[0.14em] text-subtle">
              Step {step.current} of {step.total}
            </span>
          )}
        </div>
      )}

      {(title || description) && (
        <div className="mb-6 space-y-1.5">
          {title && <h1 className="font-display text-[1.75rem] leading-tight text-ink">{title}</h1>}
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
      )}

      {children}

      {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
    </div>
  );
}

/** Progress rail shown above the registration wizard. */
export function StepRail({ current, total }: { current: number; total: number }) {
  return (
    <div className="mb-6 flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={cn(
            'h-0.5 flex-1 rounded-full transition-colors duration-500',
            index < current ? 'bg-ink' : 'bg-line',
          )}
        />
      ))}
    </div>
  );
}

/** Small print under an auth card — "New to ARTINU? Register as Artist". */
export function AuthFootnote({
  question,
  action,
  to,
}: {
  question: string;
  action: string;
  to: string;
}) {
  return (
    <>
      {question}{' '}
      <Link to={to} className="font-medium text-bronze underline-offset-4 hover:underline">
        {action}
      </Link>
    </>
  );
}
