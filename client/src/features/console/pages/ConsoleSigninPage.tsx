import {
  DEFAULT_SIGNIN_SETTINGS,
  SIGNIN_LIMITS,
  formatDate,
  type ArtworkWithArtist,
  type SigninPagePublic,
  type SigninPhoto,
  type SigninSettings,
  type SigninSettingsInput,
  type SigninSlideAdmin,
} from '@artinu/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Image as ImageIcon, Images, LogIn, MapPin, Pencil, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { SigninPreviewContext } from '@/components/layout/AuthLayout';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/display';
import { CharCount, Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Photo } from '@/components/ui/photo';
import { SimpleSelect } from '@/components/ui/select';
import { Empty, SettingSwitch, SortableRows, VisibilityToggle } from '@/features/console/pages/ConsoleContentManagerPage';
import { errorMessage } from '@/lib/api';
import { usePermissions } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { catalogService } from '@/services/catalog.service';
import { SIGNIN_PAGE_KEY, signinPageService } from '@/services/signin-page.service';

/**
 * Console → Sign-in Page Manager.
 *
 * The photographs people see as they sign in: the carousel beside the form,
 * and the photograph behind the whole page. Every one is an approved photograph
 * from the gallery, referenced rather than uploaded again, so it keeps its
 * photographer's credit and leaves the sign-in page if it ever leaves the
 * gallery. The CEO and managers curate the carousel; the background and the
 * timing are the CEO's. The API enforces both, whatever this screen shows.
 */

const SLIDES_KEY = ['signin-admin', 'slides'] as const;
const SETTINGS_KEY = ['signin-admin', 'settings'] as const;

type SettingsFields = SigninSettingsInput;
const fieldsOf = (settings: SigninSettings): SettingsFields => ({
  intervalSeconds: settings.intervalSeconds,
  autoplay: settings.autoplay,
  pauseOnHover: settings.pauseOnHover,
  transition: settings.transition,
  backgroundArtworkId: settings.backgroundArtworkId,
  overlay: settings.overlay,
  blur: settings.blur,
});

const photoOfArtwork = (artwork: ArtworkWithArtist): SigninPhoto => ({
  imageUrl: artwork.imageUrl,
  thumbnailUrl: artwork.thumbnailUrl,
  imageVariants: artwork.imageVariants ?? null,
  width: artwork.width,
  height: artwork.height,
  title: artwork.title,
  photographer: artwork.artist.name || null,
  location: artwork.location?.trim() || null,
});

function useInvalidate() {
  const queryClient = useQueryClient();
  return React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['signin-admin'] });
    void queryClient.invalidateQueries({ queryKey: SIGNIN_PAGE_KEY });
  }, [queryClient]);
}

// ── The page ─────────────────────────────────────────────────────────────────

export default function ConsoleSigninPage() {
  const { can } = usePermissions();
  const canSlides = can('signin.slides');
  const canSettings = can('signin.settings');

  const slidesQuery = useQuery({ queryKey: SLIDES_KEY, queryFn: signinPageService.slides, enabled: canSlides });
  const settingsQuery = useQuery({ queryKey: SETTINGS_KEY, queryFn: signinPageService.settings, enabled: canSlides || canSettings });
  // What the public page shows right now - the preview's fallback while nothing is curated.
  const liveQuery = useQuery({ queryKey: SIGNIN_PAGE_KEY, queryFn: () => signinPageService.page().catch(() => null) });

  // Unsaved settings, so the preview can show a change before anyone saves it.
  const [edit, setEdit] = React.useState<{ fields: SettingsFields; photo: SigninPhoto | null } | null>(null);
  const savedRef = React.useRef<SettingsFields | null>(null);
  React.useEffect(() => {
    const data = settingsQuery.data;
    if (!data) return;
    const next = fieldsOf(data);
    const before = savedRef.current;
    savedRef.current = next;
    setEdit((current) => {
      if (!current || !before) return { fields: next, photo: data.background };
      // Saving one card refetches the settings; edits still unsaved in the
      // other card survive it.
      const keep = <K extends keyof SettingsFields>(key: K) => (current.fields[key] !== before[key] ? current.fields[key] : next[key]);
      const fields = Object.fromEntries((Object.keys(next) as (keyof SettingsFields)[]).map((key) => [key, keep(key)])) as SettingsFields;
      return { fields, photo: fields.backgroundArtworkId === next.backgroundArtworkId ? data.background : current.photo };
    });
  }, [settingsQuery.data]);
  const draft = edit?.fields ?? null;
  const draftBackground = edit?.photo ?? null;

  const [preview, setPreview] = React.useState<{ startAt?: string } | null>(null);

  if (!canSlides && !canSettings) {
    return (
      <div className="space-y-6">
        <PageHeader title="Sign-in Page Manager" icon={LogIn} />
        <EmptyState
          icon={<LogIn />}
          title="Not part of your role"
          description="The sign-in page's photographs are managed by the CEO and managers."
        />
      </div>
    );
  }

  const previewPage = (): SigninPagePublic => {
    const settings = draft ?? { ...DEFAULT_SIGNIN_SETTINGS };
    const live = liveQuery.data ?? null;
    const active = (slidesQuery.data ?? []).filter((slide) => slide.isActive && slide.publishable);
    const backgroundPhoto = settings.backgroundArtworkId ? draftBackground : (live?.background ?? null);
    return {
      settings: {
        intervalMs: settings.intervalSeconds * 1000,
        autoplay: settings.autoplay,
        pauseOnHover: settings.pauseOnHover,
        transition: settings.transition,
      },
      background: backgroundPhoto ? { ...backgroundPhoto, overlay: settings.overlay, blur: settings.blur } : null,
      slides: active.length
        ? active.map((slide) => ({
            ...slide.artwork,
            key: slide.id,
            title: slide.titleOverride || slide.artwork.title,
            caption: slide.caption,
          }))
        : (live?.slides ?? []),
      source: active.length ? 'curated' : 'gallery',
    };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sign-in Page Manager"
        icon={LogIn}
        description="The photographs people see as they sign in - the carousel beside the form and the photograph behind the page. Only approved gallery photographs can be used, and nothing is copied: each keeps its photographer's credit."
        actions={
          <Button variant="outline" onClick={() => setPreview({})}>
            <Eye /> Preview sign-in page
          </Button>
        }
      />

      {canSlides && (
        <SlidesCard
          slides={slidesQuery.data}
          loading={slidesQuery.isLoading}
          onPreview={(startAt) => setPreview({ startAt })}
        />
      )}

      {draft && settingsQuery.data && (
        <div className="grid gap-6 xl:grid-cols-2">
          <BackgroundCard
            saved={settingsQuery.data}
            draft={draft}
            background={draftBackground}
            livePhoto={liveQuery.data?.background ?? null}
            editable={canSettings}
            onChange={(patch, photo) =>
              setEdit((current) =>
                current ? { fields: { ...current.fields, ...patch }, photo: photo === undefined ? current.photo : photo } : current,
              )
            }
          />
          <TimingCard
            saved={settingsQuery.data}
            draft={draft}
            editable={canSettings}
            onChange={(patch) => setEdit((current) => (current ? { ...current, fields: { ...current.fields, ...patch } } : current))}
          />
        </div>
      )}

      {preview && <SigninPreview page={previewPage()} startAt={preview.startAt} onClose={() => setPreview(null)} />}
    </div>
  );
}

// ── The carousel ─────────────────────────────────────────────────────────────

function SlidesCard({
  slides,
  loading,
  onPreview,
}: {
  slides: SigninSlideAdmin[] | undefined;
  loading: boolean;
  onPreview: (startAt?: string) => void;
}) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  const [editing, setEditing] = React.useState<SigninSlideAdmin | 'new' | null>(null);
  const [removing, setRemoving] = React.useState<SigninSlideAdmin | null>(null);

  const toggle = useMutation({
    mutationFn: (slide: SigninSlideAdmin) => signinPageService.updateSlide(slide.id, { isActive: !slide.isActive }),
    onSuccess: (slide) => {
      toast.success(slide.isActive ? 'Shown on the sign-in page' : 'Hidden from the sign-in page');
      invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const reorder = useMutation({
    mutationFn: (ordered: SigninSlideAdmin[]) => signinPageService.reorder(ordered.map((slide) => slide.id)),
    // Move the rows at once; put them back if the server refuses.
    onMutate: (ordered) => {
      const previous = queryClient.getQueryData<SigninSlideAdmin[]>(SLIDES_KEY);
      queryClient.setQueryData(SLIDES_KEY, ordered.map((slide, position) => ({ ...slide, position })));
      return { previous };
    },
    onError: (error, _ordered, context) => {
      if (context?.previous) queryClient.setQueryData(SLIDES_KEY, context.previous);
      toast.error(errorMessage(error));
    },
    onSettled: invalidate,
  });

  const remove = useMutation({
    mutationFn: (slide: SigninSlideAdmin) => signinPageService.removeSlide(slide.id),
    onSuccess: () => {
      toast.success('Removed from the sign-in carousel');
      setRemoving(null);
      invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const list = slides ?? [];
  const shown = list.filter((slide) => slide.isActive && slide.publishable).length;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle>Carousel</CardTitle>
          <CardDescription>
            One photograph at a time beside the sign-in form, in this order. Drag to reorder.
            {list.length > 0 && shown === 0 && ' None is shown, so the page is using gallery photographs instead.'}
          </CardDescription>
        </div>
        <Button onClick={() => setEditing('new')} disabled={list.length >= SIGNIN_LIMITS.slides.max}>
          <Plus /> Add photograph
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <Empty
            icon={Images}
            title="No photographs chosen yet"
            description="Until you add some, the sign-in page shows the gallery's most popular landscape photographs."
            action={
              <Button variant="outline" onClick={() => setEditing('new')}>
                <Plus /> Add photograph
              </Button>
            }
          />
        ) : (
          <SortableRows items={list} onReorder={(ordered) => reorder.mutate(ordered)}>
            {(slide, handle) => (
              <SlideRow
                slide={slide}
                order={list.indexOf(slide) + 1}
                handle={handle}
                pending={toggle.isPending && toggle.variables?.id === slide.id}
                onToggle={() => toggle.mutate(slide)}
                onEdit={() => setEditing(slide)}
                onRemove={() => setRemoving(slide)}
                onPreview={() => onPreview(slide.id)}
              />
            )}
          </SortableRows>
        )}
      </CardContent>

      {editing && (
        <SlideDialog
          slide={editing === 'new' ? null : editing}
          taken={new Set(list.map((slide) => slide.artworkId))}
          onClose={() => setEditing(null)}
          onSaved={invalidate}
        />
      )}

      <Dialog open={Boolean(removing)} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove from the carousel?</DialogTitle>
            <DialogDescription>
              “{removing?.titleOverride || removing?.artwork.title}” comes off the sign-in page straight away. The
              photograph itself stays in the gallery, untouched.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function SlideRow({
  slide,
  order,
  handle,
  pending,
  onToggle,
  onEdit,
  onRemove,
  onPreview,
}: {
  slide: SigninSlideAdmin;
  order: number;
  handle: React.ReactNode;
  pending: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onPreview: () => void;
}) {
  const title = slide.titleOverride || slide.artwork.title;
  return (
    <>
      {handle}
      <span className="w-6 shrink-0 text-center font-label text-xs tabular-nums text-subtle" aria-label={`Position ${order}`}>
        {order}
      </span>
      <Photo
        src={slide.artwork.thumbnailUrl || slide.artwork.imageUrl}
        variants={slide.artwork.imageVariants}
        alt=""
        thumbnail
        className="h-16 w-24 shrink-0 rounded-md"
      />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
          <span className="truncate">{title}</span>
          {!slide.publishable ? (
            <Badge variant="warning">Not approved - skipped</Badge>
          ) : slide.isActive ? (
            <Badge variant="success">Active</Badge>
          ) : (
            <Badge>Inactive</Badge>
          )}
        </p>
        <p className="truncate text-sm text-muted">
          {slide.artwork.photographer ?? 'Photographer unknown'}
          {slide.artwork.location && ` · ${slide.artwork.location}`}
          {slide.titleOverride && <span className="text-subtle"> · titled “{slide.artwork.title}” in the gallery</span>}
        </p>
        <p className="text-xs text-subtle">
          Updated {formatDate(slide.updatedAt)}
          {slide.updatedByName && ` by ${slide.updatedByName}`}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <VisibilityToggle checked={slide.isActive} onChange={onToggle} disabled={pending || (!slide.isActive && !slide.publishable)} />
        <Button variant="ghost" size="icon" aria-label={`Preview “${title}”`} onClick={onPreview} disabled={!slide.isActive || !slide.publishable}>
          <Eye />
        </Button>
        <Button variant="ghost" size="icon" aria-label={`Edit “${title}”`} onClick={onEdit}>
          <Pencil />
        </Button>
        <Button variant="ghost" size="icon" aria-label={`Remove “${title}”`} className="text-danger hover:bg-danger/10" onClick={onRemove}>
          <Trash2 />
        </Button>
      </div>
    </>
  );
}

/**
 * Add a photograph in two steps - choose it from the approved gallery, then see
 * it as the carousel will show it, adjust the title and caption, and save - or
 * edit one already in the carousel (the second step alone).
 */
function SlideDialog({
  slide,
  taken,
  onClose,
  onSaved,
}: {
  slide: SigninSlideAdmin | null;
  taken: Set<string>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [chosen, setChosen] = React.useState<ArtworkWithArtist | null>(null);
  const photo: (SigninPhoto & { description: string | null }) | null = slide
    ? slide.artwork
    : chosen
      ? { ...photoOfArtwork(chosen), description: chosen.story?.trim() || chosen.description?.trim() || null }
      : null;

  const [title, setTitle] = React.useState(slide ? slide.titleOverride || slide.artwork.title : '');
  const [caption, setCaption] = React.useState(slide?.caption ?? '');
  const [active, setActive] = React.useState(slide?.isActive ?? true);

  const choose = (artwork: ArtworkWithArtist) => {
    setChosen(artwork);
    setTitle(artwork.title);
    // The photograph's own words, shortened to fit - edit or clear as wanted.
    const words = artwork.story?.trim() || artwork.description?.trim() || '';
    setCaption(words.length > SIGNIN_LIMITS.caption.max ? `${words.slice(0, SIGNIN_LIMITS.caption.max - 1).trimEnd()}…` : words);
  };

  const save = useMutation({
    mutationFn: () => {
      const values = { titleOverride: title.trim() || null, caption: caption.trim() || null, isActive: active };
      return slide ? signinPageService.updateSlide(slide.id, values) : signinPageService.addSlide({ artworkId: chosen!.id, ...values });
    },
    onSuccess: () => {
      toast.success(slide ? 'Slide updated' : 'Added to the sign-in carousel');
      onSaved();
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const tooLong = caption.length > SIGNIN_LIMITS.caption.max || title.length > SIGNIN_LIMITS.title.max;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{slide ? 'Edit slide' : photo ? 'Check how it will look' : 'Add a photograph'}</DialogTitle>
          <DialogDescription>
            {photo
              ? 'This is how the carousel will show it. The photographer and place come from the photograph itself.'
              : 'Choose from the approved gallery. The photograph is used as it is - nothing is uploaded again.'}
          </DialogDescription>
        </DialogHeader>

        {!photo ? (
          <GalleryGrid taken={taken} onPick={choose} />
        ) : (
          <div className="grid gap-6 py-1 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
            <CarouselMock photo={photo} title={title || photo.title} caption={caption} />
            <div className="space-y-4">
              <Field label="Display title" htmlFor="slide-title" hint="Prefilled with the photograph's title." aside={<CharCount value={title} max={SIGNIN_LIMITS.title.max} />}>
                <Input id="slide-title" value={title} onChange={(event) => setTitle(event.target.value)} />
              </Field>
              <Field label="Caption" htmlFor="slide-caption" hint="Optional - a line or two shown under the credit." aside={<CharCount value={caption} max={SIGNIN_LIMITS.caption.max} />}>
                <Textarea id="slide-caption" rows={3} value={caption} onChange={(event) => setCaption(event.target.value)} />
              </Field>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md bg-sand-soft px-4 py-3 text-sm">
                <dt className="text-muted">Photographer</dt>
                <dd className="text-ink">{photo.photographer ?? 'Not credited'}</dd>
                <dt className="text-muted">Location</dt>
                <dd className="text-ink">{photo.location ?? 'Not recorded'}</dd>
              </dl>
              <label className="flex items-center justify-between gap-4 text-sm">
                <span>
                  <span className="block font-medium text-ink">Active</span>
                  <span className="text-xs text-muted">Shown on the sign-in page as soon as you save.</span>
                </span>
                <Switch checked={active} onCheckedChange={setActive} />
              </label>
            </div>
          </div>
        )}

        <DialogFooter>
          {!slide && photo && (
            <Button variant="ghost" className="mr-auto" onClick={() => setChosen(null)}>
              Choose another
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {photo && (
            <Button loading={save.isPending} disabled={tooLong} onClick={() => save.mutate()}>
              <Save /> {slide ? 'Save changes' : 'Add to carousel'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The carousel panel in miniature - photograph, glass caption and all. */
function CarouselMock({ photo, title, caption }: { photo: SigninPhoto; title: string; caption: string }) {
  return (
    <div className="relative aspect-4/5 overflow-hidden rounded-2xl bg-ink-soft" aria-label="Preview in the sign-in carousel">
      <Photo src={photo.imageUrl} variants={photo.imageVariants} alt="" hero sizes="240px" className="absolute inset-0 size-full" />
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgb(20_18_15/0.2)_0%,rgb(20_18_15/0)_40%,rgb(20_18_15/0.6)_100%)]" />
      <div className="absolute inset-x-2.5 bottom-2.5 rounded-xl border border-white/20 bg-[rgb(20_18_15/0.3)] px-3 py-2.5 text-white backdrop-blur-xl">
        <p className="font-label text-[0.5625rem] uppercase tracking-[0.18em] text-white/70">From the ARTINU gallery</p>
        <p className="mt-1 truncate font-display text-[0.9375rem] leading-snug">{title}</p>
        {photo.photographer && <p className="truncate text-[0.6875rem] text-white/80">by {photo.photographer}</p>}
        {caption.trim() && <p className="mt-1 text-[0.6875rem] leading-snug text-white/85 line-clamp-2">{caption}</p>}
        {photo.location && (
          <p className="mt-1.5 flex items-center gap-1 text-[0.625rem] text-white/75">
            <MapPin className="size-3 shrink-0" aria-hidden />
            <span className="truncate">Captured in {photo.location}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/** The approved gallery, searchable. `taken` marks what is already in use. */
function GalleryGrid({ taken, onPick }: { taken?: Set<string>; onPick: (artwork: ArtworkWithArtist) => void }) {
  const [term, setTerm] = React.useState('');
  const [search, setSearch] = React.useState('');
  React.useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim()), 300);
    return () => clearTimeout(timer);
  }, [term]);

  const { data, isFetching } = useQuery({
    queryKey: ['signin-admin', 'gallery', search],
    queryFn: () => catalogService.gallery({ q: search || undefined, pageSize: 24, sort: 'popular' }),
    staleTime: 60_000,
  });
  const results = data?.items ?? [];

  return (
    <div className="space-y-4 py-1">
      <Input
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        placeholder="Search by title, photographer, place or tag"
        icon={<Search />}
        aria-label="Search the gallery"
      />
      <div role="listbox" aria-label="Approved photographs" className="grid max-h-[52vh] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
        {isFetching && results.length === 0
          ? Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="aspect-4/3 w-full rounded-md" />)
          : results.map((artwork) => {
              const used = taken?.has(artwork.id) ?? false;
              return (
                <button
                  key={artwork.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  disabled={used}
                  onClick={() => onPick(artwork)}
                  title={`${artwork.title} - ${artwork.artist.name}`}
                  className={cn(
                    'group overflow-hidden rounded-md border border-line text-left transition-all',
                    used ? 'cursor-not-allowed opacity-45' : 'hover:border-bronze hover:shadow-card',
                  )}
                >
                  <Photo src={artwork.thumbnailUrl || artwork.imageUrl} variants={artwork.imageVariants} alt="" thumbnail ratio="aspect-4/3" />
                  <span className="block truncate px-2.5 pt-2 text-xs font-medium text-ink">{artwork.title}</span>
                  <span className="block truncate px-2.5 pb-2 text-[0.6875rem] text-muted">
                    {used ? 'Already in the carousel' : artwork.artist.name}
                  </span>
                </button>
              );
            })}
      </div>
      {!isFetching && results.length === 0 && (
        <p className="py-6 text-center text-sm text-muted">
          {search ? `No approved photographs match “${search}”.` : 'There are no approved photographs yet.'}
        </p>
      )}
    </div>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────────

function useSaveSettings(saved: SigninSettings) {
  const invalidate = useInvalidate();
  return useMutation({
    // Each card saves only its own fields, on top of what is saved now.
    mutationFn: (patch: Partial<SettingsFields>) => signinPageService.saveSettings({ ...fieldsOf(saved), ...patch }),
    onSuccess: () => {
      toast.success('Sign-in page updated');
      invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

function ReadOnlyNote({ editable }: { editable: boolean }) {
  if (editable) return null;
  return <p className="rounded-md bg-sand-soft px-3 py-2 text-xs text-muted">Only the CEO can change these. You can see them and preview them.</p>;
}

function BackgroundCard({
  saved,
  draft,
  background,
  livePhoto,
  editable,
  onChange,
}: {
  saved: SigninSettings;
  draft: SettingsFields;
  background: SigninPhoto | null;
  livePhoto: SigninPhoto | null;
  editable: boolean;
  onChange: (patch: Partial<SettingsFields>, photo?: SigninPhoto | null) => void;
}) {
  const save = useSaveSettings(saved);
  const [picking, setPicking] = React.useState(false);
  const shown = draft.backgroundArtworkId ? background : livePhoto;
  const dirty =
    draft.backgroundArtworkId !== saved.backgroundArtworkId || draft.overlay !== saved.overlay || draft.blur !== saved.blur;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign-in Background</CardTitle>
        <CardDescription>The photograph behind the whole page, softened and darkened so the form stays easy to read. Separate from the carousel.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* The page in miniature: the background as it will look, and the container floating on it. */}
        <div className="relative aspect-video overflow-hidden rounded-xl bg-ink" aria-label="Background preview">
          {shown && (
            <div className="absolute inset-0 scale-110" style={{ filter: draft.blur ? `blur(${draft.blur / 3}px)` : undefined }}>
              <Photo src={shown.imageUrl} variants={shown.imageVariants} alt="" hero sizes="480px" tone="bg-ink" className="size-full" />
            </div>
          )}
          <div className="absolute inset-0" style={{ backgroundColor: `rgb(12 10 8 / ${draft.overlay / 100})` }} />
          <div className="absolute inset-[10%] grid grid-cols-[2fr_3fr] gap-1 rounded-lg bg-surface p-1 shadow-[0_20px_40px_-12px_rgb(0_0_0/0.6)]">
            <div className="space-y-1.5 p-2">
              <div className="h-1.5 w-8 rounded-full bg-ink/80" />
              <div className="mt-3 h-2.5 w-3/4 rounded-full bg-ink/70" />
              <div className="h-1.5 w-1/2 rounded-full bg-line" />
              <div className="mt-2 h-3 w-full rounded bg-canvas" />
              <div className="h-3 w-full rounded bg-canvas" />
              <div className="h-3 w-full rounded bg-ink" />
            </div>
            <div className="rounded-md bg-ink-soft" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="min-w-0 text-muted">
            {draft.backgroundArtworkId && background ? (
              <>
                <span className="font-medium text-ink">{background.title}</span>
                {background.photographer && ` by ${background.photographer}`}
              </>
            ) : (
              <>
                <span className="font-medium text-ink">Automatic</span> - a popular gallery photograph that is not in the carousel
                {livePhoto && ` (now “${livePhoto.title}”)`}
              </>
            )}
          </p>
          {editable && (
            <div className="flex gap-2">
              {draft.backgroundArtworkId && (
                <Button variant="ghost" size="sm" onClick={() => onChange({ backgroundArtworkId: null }, null)}>
                  <RotateCcw /> Use automatic
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
                <ImageIcon /> {draft.backgroundArtworkId ? 'Change photograph' : 'Choose photograph'}
              </Button>
            </div>
          )}
        </div>

        <fieldset disabled={!editable} className="space-y-4">
          <Range
            id="signin-overlay"
            label="Overlay darkness"
            value={draft.overlay}
            unit="%"
            min={SIGNIN_LIMITS.overlay.min}
            max={SIGNIN_LIMITS.overlay.max}
            step={5}
            onChange={(overlay) => onChange({ overlay })}
          />
          <Range
            id="signin-blur"
            label="Blur"
            value={draft.blur}
            unit="px"
            min={SIGNIN_LIMITS.blur.min}
            max={SIGNIN_LIMITS.blur.max}
            step={1}
            onChange={(blur) => onChange({ blur })}
          />
        </fieldset>

        <ReadOnlyNote editable={editable} />
        <SettingsFooter
          saved={saved}
          dirty={dirty}
          editable={editable}
          pending={save.isPending}
          onReset={() =>
            onChange({ backgroundArtworkId: saved.backgroundArtworkId, overlay: saved.overlay, blur: saved.blur }, saved.background)
          }
          onSave={() => save.mutate({ backgroundArtworkId: draft.backgroundArtworkId, overlay: draft.overlay, blur: draft.blur })}
        />
      </CardContent>

      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Choose the background photograph</DialogTitle>
            <DialogDescription>From the approved gallery. A landscape photograph without fine detail works best behind the page.</DialogDescription>
          </DialogHeader>
          <GalleryGrid
            onPick={(artwork) => {
              onChange({ backgroundArtworkId: artwork.id }, photoOfArtwork(artwork));
              setPicking(false);
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPicking(false)}>
              <X /> Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

const INTERVALS = [3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 30];

function TimingCard({
  saved,
  draft,
  editable,
  onChange,
}: {
  saved: SigninSettings;
  draft: SettingsFields;
  editable: boolean;
  onChange: (patch: Partial<SettingsFields>) => void;
}) {
  const save = useSaveSettings(saved);
  const intervals = INTERVALS.includes(draft.intervalSeconds) ? INTERVALS : [...INTERVALS, draft.intervalSeconds].sort((a, b) => a - b);
  const dirty =
    draft.intervalSeconds !== saved.intervalSeconds ||
    draft.autoplay !== saved.autoplay ||
    draft.pauseOnHover !== saved.pauseOnHover ||
    draft.transition !== saved.transition;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Carousel timing</CardTitle>
        <CardDescription>How the photographs beside the form move. Visitors can always step through them by hand.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <fieldset disabled={!editable} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Each photograph for" htmlFor="signin-interval">
              <SimpleSelect
                id="signin-interval"
                value={String(draft.intervalSeconds)}
                onValueChange={(value) => onChange({ intervalSeconds: Number(value) })}
                options={intervals.map((seconds) => ({ value: String(seconds), label: `${seconds} seconds` }))}
                disabled={!editable}
              />
            </Field>
            <Field label="Transition" htmlFor="signin-transition">
              <SimpleSelect
                id="signin-transition"
                value={draft.transition}
                onValueChange={(value) => onChange({ transition: value as SettingsFields['transition'] })}
                options={[
                  { value: 'fade', label: 'Smooth fade' },
                  { value: 'slide', label: 'Gentle slide' },
                ]}
                disabled={!editable}
              />
            </Field>
          </div>
          <div>
            <SettingSwitch
              id="signin-autoplay"
              label="Play automatically"
              description="Move to the next photograph on its own. Off, visitors step through by hand."
              checked={draft.autoplay}
              onChange={(autoplay) => onChange({ autoplay })}
            />
            <SettingSwitch
              id="signin-pause"
              label="Pause on hover"
              description="Hold the photograph while the pointer rests on it, so its details can be read."
              checked={draft.pauseOnHover}
              onChange={(pauseOnHover) => onChange({ pauseOnHover })}
            />
          </div>
        </fieldset>
        <ReadOnlyNote editable={editable} />
        <SettingsFooter
          saved={saved}
          dirty={dirty}
          editable={editable}
          pending={save.isPending}
          onReset={() =>
            onChange({ intervalSeconds: saved.intervalSeconds, autoplay: saved.autoplay, pauseOnHover: saved.pauseOnHover, transition: saved.transition })
          }
          onSave={() =>
            save.mutate({ intervalSeconds: draft.intervalSeconds, autoplay: draft.autoplay, pauseOnHover: draft.pauseOnHover, transition: draft.transition })
          }
        />
      </CardContent>
    </Card>
  );
}

function Range({
  id,
  label,
  value,
  unit,
  min,
  max,
  step,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <label htmlFor={id} className="font-medium text-ink">
          {label}
        </label>
        <span className="tabular-nums text-muted">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-bronze disabled:opacity-50"
      />
    </div>
  );
}

function SettingsFooter({
  saved,
  dirty,
  editable,
  pending,
  onReset,
  onSave,
}: {
  saved: SigninSettings;
  dirty: boolean;
  editable: boolean;
  pending: boolean;
  onReset: () => void;
  onSave: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-4">
      <p className="text-xs text-subtle">
        {saved.updatedAt
          ? `Last changed ${formatDate(saved.updatedAt)}${saved.updatedByName ? ` by ${saved.updatedByName}` : ''}`
          : 'Using the defaults'}
        {dirty && ' · unsaved changes show in the preview'}
      </p>
      {editable && (
        <div className="flex gap-2">
          {dirty && (
            <Button variant="ghost" size="sm" onClick={onReset}>
              Discard
            </Button>
          )}
          <Button size="sm" loading={pending} disabled={!dirty} onClick={onSave}>
            <Save /> Save
          </Button>
        </div>
      )}
    </div>
  );
}

// ── Preview ──────────────────────────────────────────────────────────────────

const SignInPage = React.lazy(() => import('@/features/auth/pages/SignInPage'));

/**
 * The real sign-in page, full screen over Console, showing the choices on this
 * screen - saved or not - with its form inert. It renders in a portal so
 * nothing in Console's layout can contain it.
 */
function SigninPreview({ page, startAt, onClose }: { page: SigninPagePublic; startAt?: string; onClose: () => void }) {
  React.useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Sign-in page preview" className="fixed inset-0 z-100 overflow-y-auto bg-ink">
      <SigninPreviewContext.Provider value={{ page, startAt }}>
        <React.Suspense fallback={<div className="grid min-h-dvh place-items-center text-sm text-white/70">Loading preview…</div>}>
          <SignInPage />
        </React.Suspense>
      </SigninPreviewContext.Provider>
      <div className="fixed left-1/2 top-3 z-101 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink/90 py-1.5 pl-4 pr-1.5 text-xs text-white shadow-lg ring-1 ring-white/15 backdrop-blur">
        <span>Preview - includes unsaved changes; the form is disabled</span>
        <Button size="sm" variant="light" shape="pill" onClick={onClose} autoFocus>
          Close
        </Button>
      </div>
    </div>,
    document.body,
  );
}
