import {
  LOCATION_CATEGORIES,
  LOCATION_CATEGORY_LABELS,
  locationInputSchema,
  type AdminLocation,
  type LocationInput,
  type PlaceResult,
} from '@artinu/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, ImagePlus, Loader2, LocateFixed, MapPinned, Pencil, Plus, Trash2, X } from 'lucide-react';
import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { SimpleSelect } from '@/components/ui/select';
import { StatGrid, StatTile } from '@/components/ui/stat';
import { errorMessage, fieldErrors } from '@/lib/api';
import { usePermissions } from '@/lib/permissions';
import { communityAdminService, communityService } from '@/services/community.service';
import { MapPicker } from '@/features/community/components/MapPicker';
import { MapView } from '@/features/community/components/MapView';
import { monogram } from '@/features/community/monogram';

type Draft = Omit<LocationInput, 'latitude' | 'longitude'> & { latitude: number | null; longitude: number | null };

const EMPTY: Draft = {
  name: '',
  category: 'cafe',
  addressLine1: '',
  addressLine2: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  pin: '',
  country: 'India',
  latitude: null,
  longitude: null,
  logoUrl: null,
  coverUrl: null,
  photoUrls: [],
  description: '',
  phone: '',
  email: '',
  websiteUrl: '',
  mapsUrl: '',
  status: 'active',
  branch: null,
};

const draftFrom = (location: AdminLocation): Draft => ({
  name: location.name,
  category: location.category,
  addressLine1: location.addressLine1,
  addressLine2: location.addressLine2 ?? '',
  city: location.city,
  state: location.state ?? '',
  pin: location.pin ?? '',
  country: location.country,
  latitude: location.latitude,
  longitude: location.longitude,
  logoUrl: location.logoUrl,
  coverUrl: location.coverUrl,
  photoUrls: location.photoUrls,
  description: location.description ?? '',
  phone: location.phone ?? '',
  email: location.email ?? '',
  websiteUrl: location.websiteUrl ?? '',
  mapsUrl: location.mapsUrl ?? '',
  status: location.status,
  branch: location.branch,
});

/** Empty strings become null, and a missing directions link is made from the coordinates. */
function toInput(draft: Draft): unknown {
  const blank = (value?: string | null) => (value?.trim() ? value.trim() : null);
  return {
    ...draft,
    addressLine2: blank(draft.addressLine2),
    state: blank(draft.state),
    pin: blank(draft.pin),
    description: blank(draft.description),
    phone: blank(draft.phone),
    email: blank(draft.email),
    websiteUrl: blank(draft.websiteUrl),
    mapsUrl:
      blank(draft.mapsUrl) ??
      (draft.latitude != null && draft.longitude != null ? `https://www.google.com/maps/search/?api=1&query=${draft.latitude},${draft.longitude}` : null),
    branch: blank(draft.branch),
  };
}

function ImageField({ label, hint, value, onChange }: { label: string; hint: string; value: string | null | undefined; onChange: (url: string | null) => void }) {
  const [busy, setBusy] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-3">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-canvas-soft">
          {value ? <img src={value} alt="" className="size-full object-cover" /> : <ImagePlus className="size-5 text-subtle" />}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy && <Loader2 className="animate-spin" />} {value ? 'Replace' : 'Upload'}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
              Remove
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            setBusy(true);
            try {
              onChange(await communityAdminService.uploadImage(file));
            } catch (error) {
              toast.error(errorMessage(error));
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
    </Field>
  );
}

function LocationDialog({ open, onOpenChange, location }: { open: boolean; onOpenChange: (open: boolean) => void; location: AdminLocation | null }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = React.useState<Draft>(EMPTY);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [places, setPlaces] = React.useState<PlaceResult[] | null>(null);
  const [finding, setFinding] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const photosInput = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setDraft(location ? draftFrom(location) : EMPTY);
      setErrors({});
      setPlaces(null);
    }
  }, [open, location]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: async () => {
      const parsed = locationInputSchema.safeParse(toInput(draft));
      if (!parsed.success) {
        const next: Record<string, string> = {};
        for (const issue of parsed.error.issues) next[String(issue.path[0] ?? 'form')] ??= issue.message;
        if (draft.latitude == null) next.latitude = 'Pick the location on the map';
        setErrors(next);
        throw new Error('Check the highlighted fields.');
      }
      return location ? communityAdminService.updateLocation(location.id, parsed.data) : communityAdminService.createLocation(parsed.data);
    },
    onSuccess: (saved) => {
      toast.success(location ? `${saved.name} updated` : `${saved.name} added`);
      void queryClient.invalidateQueries({ queryKey: ['console', 'locations'] });
      void queryClient.invalidateQueries({ queryKey: ['community'] });
      onOpenChange(false);
    },
    onError: (error) => {
      const fromServer = fieldErrors(error);
      if (Object.keys(fromServer).length) setErrors(fromServer);
      toast.error(errorMessage(error));
    },
  });

  const findOnMap = async () => {
    const query = [draft.addressLine1, draft.addressLine2, draft.city, draft.state, draft.pin].filter(Boolean).join(', ');
    if (query.length < 4) {
      toast.error('Enter the street address and city first.');
      return;
    }
    setFinding(true);
    try {
      const results = await communityService.places(query);
      setPlaces(results);
      if (results.length === 1) {
        set('latitude', results[0]!.latitude);
        set('longitude', results[0]!.longitude);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setFinding(false);
    }
  };

  const point = draft.latitude != null && draft.longitude != null ? { lat: draft.latitude, lng: draft.longitude } : null;
  const field = (key: keyof Draft, label: string, props: { required?: boolean; hint?: string; placeholder?: string; type?: string } = {}) => (
    <Field label={label} required={props.required} hint={props.hint} error={errors[key as string]} htmlFor={`loc-${String(key)}`}>
      <Input
        id={`loc-${String(key)}`}
        type={props.type ?? 'text'}
        value={(draft[key] as string | null | undefined) ?? ''}
        placeholder={props.placeholder}
        invalid={Boolean(errors[key as string])}
        onChange={(event) => set(key, event.target.value as never)}
      />
    </Field>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{location ? `Edit ${location.name}` : 'Add a location'}</DialogTitle>
          <DialogDescription>A physical space where ARTINU photographs hang. Active locations appear on the Explore map and in ARTINU in Spaces.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-6 lg:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <div className="space-y-4">
            {field('name', 'Location name', { required: true, placeholder: 'Nib & Nosh Cafe' })}
            <Field label="Category" required>
              <SimpleSelect
                value={draft.category}
                onValueChange={(value) => set('category', value as Draft['category'])}
                options={LOCATION_CATEGORIES.map((value) => ({ value, label: LOCATION_CATEGORY_LABELS[value] }))}
              />
            </Field>
            {field('addressLine1', 'Address', { required: true, placeholder: 'No. 59, 19th Main Road' })}
            {field('addressLine2', 'Area / landmark', { placeholder: '2nd Block, Rajajinagar' })}
            <div className="grid grid-cols-2 gap-3">
              {field('city', 'City', { required: true })}
              {field('state', 'State')}
              {field('pin', 'PIN code')}
              {field('country', 'Country', { required: true })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {field('phone', 'Phone')}
              {field('email', 'Email', { type: 'email' })}
            </div>
            {field('websiteUrl', 'Website', { placeholder: 'https://' })}
            <Field label="Description" error={errors.description}>
              <Textarea value={draft.description ?? ''} rows={3} onChange={(event) => set('description', event.target.value)} />
            </Field>
            <Field label="Status">
              <SimpleSelect
                value={draft.status}
                onValueChange={(value) => set('status', value as Draft['status'])}
                options={[
                  { value: 'active', label: 'Active - shown publicly' },
                  { value: 'inactive', label: 'Inactive - hidden, history kept' },
                ]}
              />
            </Field>
          </div>

          <div className="space-y-4">
            <Field label="Exact location" required error={errors.latitude ?? errors.longitude} hint="Find the address, then click the map or drag the pin to the entrance.">
              <div className="space-y-2">
                <Button type="button" variant="outline" size="sm" onClick={() => void findOnMap()} disabled={finding}>
                  {finding ? <Loader2 className="animate-spin" /> : <LocateFixed />} Find the address on the map
                </Button>
                {places && places.length > 1 && (
                  <div className="space-y-1 rounded-xl border border-line-soft bg-canvas-soft p-1.5">
                    {places.map((place) => (
                      <button
                        key={`${place.latitude},${place.longitude}`}
                        type="button"
                        onClick={() => {
                          set('latitude', place.latitude);
                          set('longitude', place.longitude);
                          setPlaces(null);
                        }}
                        className="block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-sand-soft"
                      >
                        {place.label}
                      </button>
                    ))}
                  </div>
                )}
                {places && places.length === 0 && <p className="text-xs text-muted">No match for that address - click the map to place it.</p>}
                <MapPicker value={point} onChange={(next) => setDraft((current) => ({ ...current, latitude: next.lat, longitude: next.lng }))} className="h-64" />
                <p className="font-mono text-xs text-muted">{point ? `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}` : 'Not placed yet'}</p>
              </div>
            </Field>
            <ImageField label="Business logo" hint="Square works best. Shown on the map marker." value={draft.logoUrl} onChange={(url) => set('logoUrl', url)} />
            <ImageField label="Cover photograph" hint="The space itself, wide." value={draft.coverUrl} onChange={(url) => set('coverUrl', url)} />
            <Field label="Photographs of the installation" hint="The frames on the walls, on site. Up to 12.">
              <div className="flex flex-wrap gap-2">
                {(draft.photoUrls ?? []).map((url) => (
                  <div key={url} className="group relative size-16 overflow-hidden rounded-lg border border-line">
                    <img src={url} alt="" className="size-full object-cover" />
                    <button
                      type="button"
                      onClick={() => set('photoUrls', (draft.photoUrls ?? []).filter((other) => other !== url))}
                      className="absolute right-0.5 top-0.5 inline-flex size-5 items-center justify-center rounded-full bg-ink/80 text-canvas opacity-0 group-hover:opacity-100"
                      aria-label="Remove photograph"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
                {(draft.photoUrls ?? []).length < 12 && (
                  <button type="button" onClick={() => photosInput.current?.click()} className="flex size-16 items-center justify-center rounded-lg border border-dashed border-line-strong text-muted hover:text-ink" aria-label="Add photographs">
                    {uploading ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                  </button>
                )}
              </div>
              <input
                ref={photosInput}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={async (event) => {
                  const files = [...(event.target.files ?? [])].slice(0, 12 - (draft.photoUrls ?? []).length);
                  event.target.value = '';
                  if (!files.length) return;
                  setUploading(true);
                  try {
                    const urls: string[] = [];
                    for (const file of files) urls.push(await communityAdminService.uploadImage(file));
                    setDraft((current) => ({ ...current, photoUrls: [...(current.photoUrls ?? []), ...urls] }));
                  } catch (error) {
                    toast.error(errorMessage(error));
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </Field>
            {field('mapsUrl', 'Directions link', { hint: 'Left empty, it is made from the coordinates.' })}
          </div>

          <DialogFooter className="lg:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={save.isPending || uploading}>
              {save.isPending && <Loader2 className="animate-spin" />} {location ? 'Save changes' : 'Add location'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function ConsoleLocationsPage() {
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['console', 'locations'], queryFn: communityAdminService.locations });
  const [editing, setEditing] = React.useState<AdminLocation | null>(null);
  const [open, setOpen] = React.useState(false);
  const remove = useMutation({
    mutationFn: (location: AdminLocation) => communityAdminService.deleteLocation(location.id),
    onSuccess: () => {
      toast.success('Location deleted');
      void queryClient.invalidateQueries({ queryKey: ['console', 'locations'] });
    },
    onError: (failure) => toast.error(errorMessage(failure)),
  });

  const locations = data ?? [];
  const active = locations.filter((location) => location.status === 'active');
  const cities = new Set(active.map((location) => location.city));
  const installations = locations.reduce((sum, location) => sum + location.installationCount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={MapPinned}
        eyebrow="Spaces & community"
        title="Locations"
        description="The physical spaces where ARTINU photographs hang - on the Explore map and in ARTINU in Spaces."
        actions={
          can('locations.manage') && (
            <Button onClick={() => { setEditing(null); setOpen(true); }}>
              <Plus /> Add location
            </Button>
          )
        }
      />
      <StatGrid columns={3}>
        <StatTile label="Active locations" value={active.length} />
        <StatTile label="Cities covered" value={cities.size} />
        <StatTile label="Photographs on display" value={installations} />
      </StatGrid>

      {locations.length > 0 && (
        <div className="relative h-72 overflow-hidden rounded-2xl border border-line-soft">
          <MapView photos={[]} locations={active} onPhoto={() => undefined} onLocation={(location) => { const full = locations.find((row) => row.id === location.id); if (full && full.canEdit) { setEditing(full); setOpen(true); } }} className="absolute inset-0" />
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-20 rounded-2xl" />)}</div>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : locations.length === 0 ? (
        <EmptyState icon={<MapPinned className="size-6" />} title="No locations yet" description="Add the first space where ARTINU photographs hang." />
      ) : (
        <ul className="divide-y divide-line-soft overflow-hidden rounded-2xl border border-line-soft bg-surface">
          {locations.map((location) => (
            <li key={location.id} className="flex flex-wrap items-center gap-4 px-4 py-3.5">
              <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-bronze bg-surface">
                {location.logoUrl ? <img src={location.logoUrl} alt="" className="size-full object-contain p-1" /> : <span className="font-display text-sm text-bronze-deep">{monogram(location.name)}</span>}
              </div>
              <div className="min-w-0 flex-[1_1_10rem]">
                <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  {location.name}
                  <Badge variant={location.status === 'active' ? 'success' : 'neutral'}>{location.status === 'active' ? 'Active' : 'Inactive'}</Badge>
                </p>
                <p className="truncate text-xs text-muted">
                  {LOCATION_CATEGORY_LABELS[location.category]} · {[location.addressLine1, location.city].join(', ')}
                  {location.branch ? ` · ${location.branch} branch` : ''}
                </p>
              </div>
              <p className="text-xs text-muted">
                {location.installationCount} on display · {location.totalInstallations} recorded
              </p>
              <div className="flex items-center gap-1">
                <Button asChild variant="ghost" size="sm">
                  <Link to={`/in-spaces/${location.slug}`} target="_blank"><ExternalLink /> Page</Link>
                </Button>
                {location.canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => { setEditing(location); setOpen(true); }}>
                    <Pencil /> Edit
                  </Button>
                )}
                {location.canDelete && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`Delete ${location.name}? It has no installation history, so nothing else is affected.`)) remove.mutate(location);
                    }}
                  >
                    <Trash2 /> Delete
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <LocationDialog open={open} onOpenChange={setOpen} location={editing} />
    </div>
  );
}
