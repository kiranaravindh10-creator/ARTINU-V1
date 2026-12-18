import {
  INSTALLATION_STATE_LABELS,
  LOCATION_CATEGORY_LABELS,
  formatDate,
  type AdminInstallation,
  type AdminLocation,
  type ArtworkWithArtist,
  type FrameOrientation,
  type InstallationState,
  type PrintSize,
} from '@artinu/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Frame as FrameIcon, History, Loader2, Pencil, Plus, Search, Trash2, Undo2, Upload, X } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Photo } from '@/components/ui/photo';
import { SimpleSelect } from '@/components/ui/select';
import { useDebounced } from '@/hooks/useDebounced';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { catalogService } from '@/services/catalog.service';
import { communityAdminService } from '@/services/community.service';
import { Frame, describePrint } from '@/features/community/components/GalleryFrame';
import { placeNames, useFramedEverywhere } from '@/features/community/components/FramedWork';

const FRAME_STYLES = [
  { value: 'Black frame, white mat', label: 'Black, white mat' },
  { value: 'Walnut frame, white mat', label: 'Walnut, white mat' },
  { value: 'Oak frame, white mat', label: 'Oak, white mat' },
  { value: 'White frame, white mat', label: 'White, white mat' },
] as const;

const PRINT_SIZE_OPTIONS = [
  { value: 'A4', label: 'A4 · 21 × 29.7 cm' },
  { value: 'A3', label: 'A3 · 29.7 × 42 cm' },
] as const;

/** "auto": each photograph hangs the way it was taken. */
type OrientationChoice = FrameOrientation | 'auto';
const ORIENTATION_OPTIONS = [
  { value: 'auto', label: 'As the photograph is' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
] as const;

/** On screen, A4 is drawn at A3's width divided by √2, as the paper is. */
const PRINT_SCALE: Record<PrintSize, string> = { A3: '100%', A4: '71%' };

const STATE_TONE: Record<InstallationState, 'warning' | 'success' | 'neutral'> = { draft: 'warning', active: 'success', removed: 'neutral' };
const today = () => new Date().toISOString().slice(0, 10);
const address = (location: Pick<AdminLocation, 'addressLine1' | 'addressLine2' | 'city' | 'state' | 'pin'>) =>
  [location.addressLine1, location.addressLine2, location.city, [location.state, location.pin].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/** The published gallery, searchable, for choosing photographs. Billing uses it too. */
export function GalleryPicker({ selected, onToggle, single = false }: { selected: string[]; onToggle: (artwork: ArtworkWithArtist) => void; single?: boolean }) {
  const [q, setQ] = React.useState('');
  const [page, setPage] = React.useState(1);
  const search = useDebounced(q.trim(), 300);
  React.useEffect(() => setPage(1), [search]);
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['console', 'install-gallery', search, page],
    queryFn: () => catalogService.gallery({ q: search || undefined, page, pageSize: 24, sort: 'latest' }),
    placeholderData: keepPreviousData,
  });
  const onWall = useFramedEverywhere();
  return (
    <div className="space-y-3">
      <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search title, photographer or photo ID" icon={<Search />} aria-label="Search the gallery" />
      {isLoading ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">{Array.from({ length: 12 }, (_, index) => <Skeleton key={index} className="aspect-square rounded-lg" />)}</div>
      ) : (
        <div className={cn('grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6', isFetching && 'opacity-70')}>
          {(data?.items ?? []).map((artwork) => {
            const isSelected = selected.includes(artwork.id);
            // On a café wall now: drawn in the house frame (black moulding,
            // cream mat, as GalleryFrame draws it) and named, so it is not
            // hung again by mistake. Still selectable: a photograph can hang
            // in more than one space.
            const walls = onWall.get(artwork.id);
            const where = walls?.length ? placeNames(walls) : null;
            return (
              <button
                key={artwork.id}
                type="button"
                onClick={() => onToggle(artwork)}
                className={cn('group relative overflow-hidden rounded-lg border-2 text-left transition-all', isSelected ? 'border-bronze' : 'border-transparent hover:border-line-strong')}
                title={`${artwork.title} - ${artwork.artist.name}${artwork.photoId ? ` (${artwork.photoId})` : ''}${walls?.length ? ` - on the wall at ${[...new Set(walls.map((item) => item.location.name))].join(', ')}` : ''}`}
              >
                {where ? (
                  <div className="aspect-square w-full p-[5px]" style={{ background: 'linear-gradient(145deg, #3a332d 0%, #16120f 42%, #0b0907 100%)' }}>
                    <div className="size-full bg-[#f7f4ee] p-[8%]" style={{ boxShadow: 'inset 1px 1px 2px rgb(20 18 15 / 0.22)' }}>
                      <Photo src={artwork.thumbnailUrl} variants={artwork.imageVariants} alt={artwork.title} thumbnail className="size-full" />
                    </div>
                  </div>
                ) : (
                  <Photo src={artwork.thumbnailUrl} variants={artwork.imageVariants} alt={artwork.title} thumbnail className="aspect-square w-full" />
                )}
                <span className={cn('block truncate px-1.5 text-[0.6875rem] text-ink-soft', where ? 'pt-1' : 'py-1')}>{artwork.title}</span>
                {where && (
                  <span className="flex items-center gap-1 px-1.5 pb-1 text-[0.625rem] font-medium text-bronze-deep">
                    <FrameIcon className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">On the wall · {where}</span>
                  </span>
                )}
                <span className={cn('absolute right-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-full', isSelected ? 'bg-bronze text-white' : 'bg-surface/90 text-ink opacity-0 group-hover:opacity-100')}>
                  {isSelected ? <Check className="size-3.5" /> : single ? <ChevronRight className="size-3.5" /> : <Plus className="size-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted">
          <span>Page {data.page} of {data.totalPages} · {data.total} photographs</span>
          <span className="flex gap-1">
            <Button type="button" variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft /> Previous</Button>
            <Button type="button" variant="ghost" size="sm" disabled={page >= data.totalPages} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight /></Button>
          </span>
        </div>
      )}
    </div>
  );
}

const STEPS = ['Location', 'Photographs', 'Preview', 'Details', 'Confirm'] as const;

function NewInstallationDialog({ open, onOpenChange, locations }: { open: boolean; onOpenChange: (open: boolean) => void; locations: AdminLocation[] }) {
  const queryClient = useQueryClient();
  const [step, setStep] = React.useState(0);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [chosen, setChosen] = React.useState<ArtworkWithArtist[]>([]);
  const [frameStyle, setFrameStyle] = React.useState<string>(FRAME_STYLES[0].value);
  const [printSize, setPrintSize] = React.useState<PrintSize>('A4');
  const [orientation, setOrientation] = React.useState<OrientationChoice>('auto');
  const [details, setDetails] = React.useState({ installedAt: today(), placement: '', notes: '' });

  React.useEffect(() => {
    if (open) {
      setStep(0);
      setLocationId(null);
      setChosen([]);
      setFrameStyle(FRAME_STYLES[0].value);
      setPrintSize('A4');
      setOrientation('auto');
      setDetails({ installedAt: today(), placement: '', notes: '' });
    }
  }, [open]);

  const location = locations.find((row) => row.id === locationId) ?? null;
  const create = useMutation({
    mutationFn: (publish: boolean) =>
      communityAdminService.createInstallations({
        locationId: locationId!,
        artworkIds: chosen.map((artwork) => artwork.id),
        installedAt: details.installedAt || null,
        placement: details.placement || null,
        frameStyle,
        printSize,
        frameOrientation: orientation === 'auto' ? null : orientation,
        notes: details.notes || null,
        publish,
      }),
    onSuccess: (result, publish) => {
      if (result.created.length) toast.success(`${result.created.length} ${result.created.length === 1 ? 'photograph' : 'photographs'} ${publish ? 'published at' : 'saved as drafts for'} ${location?.name}`);
      for (const skipped of result.skipped) toast.warning(skipped.reason);
      void queryClient.invalidateQueries({ queryKey: ['console', 'installations'] });
      void queryClient.invalidateQueries({ queryKey: ['console', 'locations'] });
      void queryClient.invalidateQueries({ queryKey: ['community'] });
      onOpenChange(false);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const canNext = (step === 0 && location) || (step === 1 && chosen.length > 0) || step === 2 || step === 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Install photographs</DialogTitle>
          <DialogDescription>The photograph itself is referenced, never copied - one photograph can hang in many spaces.</DialogDescription>
        </DialogHeader>
        <ol className="flex flex-wrap gap-2" aria-label="Steps">
          {STEPS.map((label, index) => (
            <li key={label} className={cn('rounded-full px-3 py-1 text-xs', index === step ? 'bg-ink text-canvas' : index < step ? 'bg-bronze-soft text-bronze-deep' : 'bg-sand-soft text-muted')}>
              {index + 1}. {label}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {locations.filter((row) => row.status === 'active').map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setLocationId(row.id)}
                className={cn('rounded-xl border p-3 text-left transition-colors', row.id === locationId ? 'border-bronze bg-bronze-soft/40' : 'border-line-soft hover:border-line-strong')}
              >
                <p className="font-medium text-ink">{row.name}</p>
                <p className="text-xs text-muted">{LOCATION_CATEGORY_LABELS[row.category]} · {address(row)}</p>
                <p className="mt-1 text-xs text-subtle">{row.installationCount} on display now</p>
              </button>
            ))}
            {!locations.some((row) => row.status === 'active') && <p className="text-sm text-muted">No active location you can install in. Add one under Locations first.</p>}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <p className="text-sm text-muted">{chosen.length} selected</p>
            <GalleryPicker
              selected={chosen.map((artwork) => artwork.id)}
              onToggle={(artwork) =>
                setChosen((current) => (current.some((item) => item.id === artwork.id) ? current.filter((item) => item.id !== artwork.id) : current.length >= 40 ? current : [...current, artwork]))
              }
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Frame">
                <SimpleSelect value={frameStyle} onValueChange={setFrameStyle} options={FRAME_STYLES} />
              </Field>
              <Field label="Print size">
                <SimpleSelect value={printSize} onValueChange={(value) => setPrintSize(value as PrintSize)} options={PRINT_SIZE_OPTIONS} />
              </Field>
              <Field label="Hang it">
                <SimpleSelect value={orientation} onValueChange={(value) => setOrientation(value as OrientationChoice)} options={ORIENTATION_OPTIONS} />
              </Field>
            </div>
            <div className="grid grid-cols-2 items-end gap-x-6 gap-y-8 rounded-2xl bg-sand-soft p-6 sm:grid-cols-3">
              {chosen.map((artwork) => {
                const hangs = orientation === 'auto' ? artwork.orientation : orientation;
                return (
                  <figure key={artwork.id}>
                    <div className="mx-auto transition-[width] duration-300" style={{ width: PRINT_SCALE[printSize] }}>
                      <Frame src={artwork.thumbnailUrl} variants={artwork.imageVariants} alt={artwork.title} orientation={hangs} frameStyle={frameStyle} printSize={printSize} />
                    </div>
                    <figcaption className="mt-3 text-center text-xs text-ink-soft">
                      <span className="font-medium text-ink">{artwork.title}</span> · {artwork.artist.name}
                      <span className="mt-0.5 block text-subtle">{describePrint(printSize, hangs)}</span>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Installed on">
              <Input type="date" value={details.installedAt} max={today()} onChange={(event) => setDetails((current) => ({ ...current, installedAt: event.target.value }))} />
            </Field>
            <Field label="Placement" hint="Where in the space - “Main wall”, “Entrance”.">
              <Input value={details.placement} onChange={(event) => setDetails((current) => ({ ...current, placement: event.target.value }))} />
            </Field>
            <Field label="Notes" className="sm:col-span-2" hint="Internal - never shown publicly.">
              <Textarea rows={3} value={details.notes} onChange={(event) => setDetails((current) => ({ ...current, notes: event.target.value }))} />
            </Field>
          </div>
        )}

        {step === 4 && location && (
          <div className="space-y-4">
            <div className="rounded-xl border border-bronze/25 bg-bronze-soft/30 p-4">
              <p className="font-label text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-bronze">Confirm the physical location</p>
              <p className="mt-1 font-display text-xl text-ink">{location.name}</p>
              <p className="text-sm text-ink-soft">{address(location)}</p>
              <p className="mt-1 text-xs text-muted">{LOCATION_CATEGORY_LABELS[location.category]} · {frameStyle} · {printSize}{orientation === 'auto' ? '' : `, ${orientation}`} · installed {details.installedAt ? formatDate(details.installedAt) : '—'}{details.placement ? ` · ${details.placement}` : ''}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {chosen.map((artwork) => (
                <span key={artwork.id} className="inline-flex items-center gap-2 rounded-full border border-line-soft py-1 pl-1 pr-3 text-xs">
                  <img src={artwork.thumbnailUrl} alt="" className="size-6 rounded-full object-cover" /> {artwork.title}
                </span>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          {step > 0 && <Button type="button" variant="ghost" onClick={() => setStep((value) => value - 1)}><ChevronLeft /> Back</Button>}
          {step < 4 ? (
            <Button type="button" disabled={!canNext} onClick={() => setStep((value) => value + 1)}>Next <ChevronRight /></Button>
          ) : (
            <>
              <Button type="button" variant="outline" disabled={create.isPending} onClick={() => create.mutate(false)}>Save as draft</Button>
              <Button type="button" disabled={create.isPending} onClick={() => create.mutate(true)}>
                {create.isPending ? <Loader2 className="animate-spin" /> : <Upload />} Publish installation
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ item, locations, onClose }: { item: AdminInstallation | null; locations: AdminLocation[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = React.useState({ locationId: '', artworkId: '', artworkTitle: '', placement: '', frameStyle: '', printSize: '', orientation: 'auto' as OrientationChoice, installedAt: '', removedAt: '', notes: '' });
  const [changingPhoto, setChangingPhoto] = React.useState(false);
  React.useEffect(() => {
    if (item) {
      setForm({
        locationId: item.location.id,
        artworkId: item.artwork.id,
        artworkTitle: item.artwork.title,
        placement: item.placement ?? '',
        frameStyle: item.frameStyle ?? FRAME_STYLES[0].value,
        printSize: item.printSize ?? '',
        orientation: item.frameOrientation ?? 'auto',
        installedAt: item.installedAt ?? '',
        removedAt: item.removedAt ?? '',
        notes: item.notes ?? '',
      });
      setChangingPhoto(false);
    }
  }, [item]);
  const save = useMutation({
    mutationFn: () =>
      communityAdminService.updateInstallation(item!.id, {
        ...(form.locationId !== item!.location.id ? { locationId: form.locationId } : {}),
        ...(form.artworkId !== item!.artwork.id ? { artworkId: form.artworkId } : {}),
        placement: form.placement || null,
        frameStyle: form.frameStyle || null,
        // Sent only when there is something to record, so an installation
        // with no size keeps saving on a database without migration 022.
        ...(form.printSize || item!.printSize ? { printSize: (form.printSize || null) as PrintSize | null } : {}),
        ...(form.orientation !== 'auto' || item!.frameOrientation
          ? { frameOrientation: form.orientation === 'auto' ? null : form.orientation }
          : {}),
        installedAt: form.installedAt || null,
        ...(item!.state === 'removed' ? { removedAt: form.removedAt || null } : {}),
        notes: form.notes || null,
      }),
    onSuccess: () => {
      toast.success('Installation updated');
      void queryClient.invalidateQueries({ queryKey: ['console', 'installations'] });
      void queryClient.invalidateQueries({ queryKey: ['community'] });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit installation</DialogTitle>
          <DialogDescription>Moving it, changing the photograph or its details is recorded in its history.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location">
            <SimpleSelect value={form.locationId} onValueChange={(value) => setForm((current) => ({ ...current, locationId: value }))} options={locations.filter((row) => row.status === 'active' || row.id === form.locationId).map((row) => ({ value: row.id, label: `${row.name} · ${row.city}` }))} />
          </Field>
          <Field label="Photograph">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm text-ink">{form.artworkTitle}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => setChangingPhoto((value) => !value)}>{changingPhoto ? 'Keep' : 'Change'}</Button>
            </div>
          </Field>
          {changingPhoto && (
            <div className="sm:col-span-2">
              <GalleryPicker single selected={[form.artworkId]} onToggle={(artwork) => { setForm((current) => ({ ...current, artworkId: artwork.id, artworkTitle: artwork.title })); setChangingPhoto(false); }} />
            </div>
          )}
          <Field label="Frame"><SimpleSelect value={form.frameStyle} onValueChange={(value) => setForm((current) => ({ ...current, frameStyle: value }))} options={FRAME_STYLES} /></Field>
          <Field label="Print size">
            <SimpleSelect
              value={form.printSize || 'none'}
              onValueChange={(value) => setForm((current) => ({ ...current, printSize: value === 'none' ? '' : value }))}
              options={[{ value: 'none', label: 'Not recorded' }, ...PRINT_SIZE_OPTIONS]}
            />
          </Field>
          <Field label="Hang it">
            <SimpleSelect value={form.orientation} onValueChange={(value) => setForm((current) => ({ ...current, orientation: value as OrientationChoice }))} options={ORIENTATION_OPTIONS} />
          </Field>
          <Field label="Placement"><Input value={form.placement} onChange={(event) => setForm((current) => ({ ...current, placement: event.target.value }))} /></Field>
          <Field label="Installed on"><Input type="date" value={form.installedAt} onChange={(event) => setForm((current) => ({ ...current, installedAt: event.target.value }))} /></Field>
          {item?.state === 'removed' && <Field label="Removed on"><Input type="date" value={form.removedAt} onChange={(event) => setForm((current) => ({ ...current, removedAt: event.target.value }))} /></Field>}
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={3} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} /></Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />} Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog({ item, onClose }: { item: AdminInstallation | null; onClose: () => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ['console', 'installation-history', item?.id],
    queryFn: () => communityAdminService.installationHistory(item!.id),
    enabled: Boolean(item),
  });
  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>History</DialogTitle>
          <DialogDescription>{item ? `“${item.artwork.title}” at ${item.location.name}` : ''} - from the audit log, which cannot be edited.</DialogDescription>
        </DialogHeader>
        {isLoading ? <Skeleton className="h-32" /> : (
          <ol className="space-y-3">
            {(data ?? []).map((entry) => (
              <li key={entry.id} className="border-l-2 border-bronze/40 pl-3">
                <p className="text-sm text-ink">{entry.summary}</p>
                <p className="text-xs text-subtle">{formatDate(entry.createdAt)} · {entry.actorEmail ?? 'system'}</p>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function ConsoleInstallationsPage() {
  const queryClient = useQueryClient();
  const [state, setState] = React.useState<InstallationState | ''>('');
  const [locationId, setLocationId] = React.useState('');
  const [q, setQ] = React.useState('');
  const search = useDebounced(q.trim(), 300);
  const [creating, setCreating] = React.useState(false);
  const [editing, setEditing] = React.useState<AdminInstallation | null>(null);
  const [history, setHistory] = React.useState<AdminInstallation | null>(null);

  const locations = useQuery({ queryKey: ['console', 'locations', 'installable'], queryFn: communityAdminService.installableLocations });
  const list = useQuery({
    queryKey: ['console', 'installations', state, locationId, search],
    queryFn: () => communityAdminService.installations({ state: state || undefined, locationId: locationId || undefined, q: search || undefined }),
    placeholderData: keepPreviousData,
  });
  const change = useMutation({
    mutationFn: ({ id, next }: { id: string; next: InstallationState }) => communityAdminService.updateInstallation(id, { state: next }),
    onSuccess: (item) => {
      toast.success(item.state === 'active' ? 'On display' : item.state === 'removed' ? 'Marked as removed' : 'Updated');
      void queryClient.invalidateQueries({ queryKey: ['console', 'installations'] });
      void queryClient.invalidateQueries({ queryKey: ['community'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const discard = useMutation({
    mutationFn: (id: string) => communityAdminService.deleteInstallation(id),
    onSuccess: () => {
      toast.success('Draft deleted');
      void queryClient.invalidateQueries({ queryKey: ['console', 'installations'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={FrameIcon}
        eyebrow="Spaces & community"
        title="ARTINU in Spaces"
        description="Which photograph hangs where. Published installations appear, framed, in ARTINU in Spaces and on the map."
        actions={<Button onClick={() => setCreating(true)} disabled={!locations.data?.length}><Plus /> Install photographs</Button>}
      />
      <div className="flex flex-wrap items-center gap-2">
        {(['', 'active', 'draft', 'removed'] as const).map((value) => (
          <button key={value || 'all'} onClick={() => setState(value)} className={cn('rounded-full border px-3 py-1.5 text-xs', state === value ? 'border-ink bg-ink text-canvas' : 'border-line text-ink-soft hover:text-ink')}>
            {value ? INSTALLATION_STATE_LABELS[value] : 'All'}
          </button>
        ))}
        <div className="ml-auto flex flex-wrap gap-2">
          <div className="w-56">
            <SimpleSelect value={locationId || 'all'} onValueChange={(value) => setLocationId(value === 'all' ? '' : value)} options={[{ value: 'all', label: 'Every location' }, ...(locations.data ?? []).map((row) => ({ value: row.id, label: row.name }))]} />
          </div>
          <div className="w-60"><Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search" icon={<Search />} aria-label="Search installations" /></div>
        </div>
      </div>

      {list.isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-20 rounded-2xl" />)}</div>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.data?.length ? (
        <EmptyState icon={<FrameIcon className="size-6" />} title="No installations here" description="Install photographs in a location to see them here and in ARTINU in Spaces." />
      ) : (
        <ul className="divide-y divide-line-soft overflow-hidden rounded-2xl border border-line-soft bg-surface">
          {list.data.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-4 px-4 py-3">
              <div className="w-14 shrink-0"><Frame src={item.artwork.thumbnailUrl} alt={item.artwork.title} orientation={item.frameOrientation ?? item.artwork.orientation} frameStyle={item.frameStyle} printSize={item.printSize} /></div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  {item.artwork.title}
                  <Badge variant={STATE_TONE[item.state]}>{INSTALLATION_STATE_LABELS[item.state]}</Badge>
                  {item.artwork.status !== 'approved' && <Badge variant="danger">Photograph unpublished</Badge>}
                </p>
                <p className="truncate text-xs text-muted">
                  {item.artist.name} · {item.location.name}, {item.location.city}
                  {item.placement ? ` · ${item.placement}` : ''}
                  {item.printSize ? ` · ${describePrint(item.printSize, item.frameOrientation ?? item.artwork.orientation)}` : ''}
                  {item.installedAt ? ` · installed ${formatDate(item.installedAt)}` : ''}
                  {item.removedAt ? ` · removed ${formatDate(item.removedAt)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {item.state === 'draft' && <Button size="sm" onClick={() => change.mutate({ id: item.id, next: 'active' })}><Upload /> Publish</Button>}
                {item.state === 'active' && <Button size="sm" variant="outline" onClick={() => change.mutate({ id: item.id, next: 'removed' })}><X /> Remove</Button>}
                {item.state === 'removed' && <Button size="sm" variant="outline" onClick={() => change.mutate({ id: item.id, next: 'active' })}><Undo2 /> Re-install</Button>}
                <Button size="sm" variant="ghost" onClick={() => setEditing(item)}><Pencil /> Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => setHistory(item)}><History /> History</Button>
                {item.state === 'draft' && <Button size="sm" variant="ghost" onClick={() => discard.mutate(item.id)}><Trash2 /> Delete</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <NewInstallationDialog open={creating} onOpenChange={setCreating} locations={locations.data ?? []} />
      <EditDialog item={editing} locations={locations.data ?? []} onClose={() => setEditing(null)} />
      <HistoryDialog item={history} onClose={() => setHistory(null)} />
    </div>
  );
}
