import {
  GALLERY_CATEGORIES,
  GALLERY_CATEGORY_LABELS,
  LOCATION_CATEGORY_LABELS,
  type GalleryCategory,
  type MapPhoto,
  type PublicLocation,
} from '@artinu/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, ExternalLink, Globe, Loader2, MapPin, Navigation, Phone, Search, X } from 'lucide-react';
import * as React from 'react';
import { Link } from 'react-router-dom';
import { EntityMeta } from '@/components/seo';
import { Avatar } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { useDebounced } from '@/hooks/useDebounced';
import { cn } from '@/lib/utils';
import { communityService } from '@/services/community.service';
import { AppreciateButton } from '@/features/community/components/engagement';
import { MapView, type MapFocus } from '@/features/community/components/MapView';
import { monogram } from '@/features/community/monogram';
import { useCommunityPath } from '@/features/community/base';

type Selection = { kind: 'photo'; photo: MapPhoto } | { kind: 'location'; location: PublicLocation };

function PhotoPreview({ photo }: { photo: MapPhoto }) {
  const to = useCommunityPath();
  return (
    <div className="space-y-3">
      <Link to={to(`/p/${photo.id}`)} className="block overflow-hidden rounded-xl bg-sand">
        <Photo src={photo.imageUrl} variants={photo.imageVariants} alt={photo.title} className="aspect-[4/3] w-full" />
      </Link>
      <div>
        <h2 className="font-display text-xl leading-snug text-ink">{photo.title}</h2>
        <Link to={`/artists/${photo.artist.slug}`} className="mt-1 flex items-center gap-2 text-sm text-ink-soft hover:text-bronze">
          <Avatar name={photo.artist.name} src={photo.artist.avatarUrl} className="size-6" /> {photo.artist.name}
        </Link>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {photo.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" /> {photo.location}
            </span>
          )}
          <span>{GALLERY_CATEGORY_LABELS[photo.category]}</span>
        </p>
      </div>
      <div className="flex items-center gap-2">
        <AppreciateButton artworkId={photo.id} appreciated={photo.appreciated} count={photo.appreciations} />
        <Link to={to(`/p/${photo.id}`)} className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-ink hover:text-bronze">
          Open <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}

/** What a space shows when it is clicked: branding, address, cover, the installation and who made it. */
export function LocationPanel({ location }: { location: PublicLocation }) {
  const to = useCommunityPath();
  const { data, isLoading } = useQuery({ queryKey: ['community', 'location', location.slug], queryFn: () => communityService.location(location.slug) });
  const detail = data ?? { ...location, installations: [], photographers: [] };
  const address = [detail.addressLine1, detail.addressLine2, detail.city, [detail.state, detail.pin].filter(Boolean).join(' '), detail.country].filter(Boolean).join(', ');
  return (
    <div className="space-y-4">
      {detail.coverUrl && (
        <div className="overflow-hidden rounded-xl bg-sand">
          <Photo src={detail.coverUrl} alt={`${detail.name}`} className="aspect-[16/9] w-full" />
        </div>
      )}
      <div className="flex items-start gap-3">
        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-bronze bg-surface shadow-subtle">
          {detail.logoUrl ? (
            <img src={detail.logoUrl} alt={`${detail.name} logo`} className="size-full object-contain p-1.5" />
          ) : (
            <span className="font-display text-lg text-bronze-deep" aria-hidden="true">{monogram(detail.name)}</span>
          )}
        </div>
        <div className="min-w-0">
          <p className="font-label text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-bronze">{LOCATION_CATEGORY_LABELS[detail.category]} · ARTINU space</p>
          <h2 className="font-display text-xl leading-snug text-ink">{detail.name}</h2>
          <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-soft">{address}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        {detail.mapsUrl && (
          <a href={detail.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-ink-soft hover:border-ink/40 hover:text-ink">
            <Navigation className="size-3.5" /> Directions
          </a>
        )}
        {detail.websiteUrl && (
          <a href={detail.websiteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-ink-soft hover:border-ink/40 hover:text-ink">
            <Globe className="size-3.5" /> Website
          </a>
        )}
        {detail.phone && (
          <a href={`tel:${detail.phone.replace(/\s+/g, '')}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-ink-soft hover:border-ink/40 hover:text-ink">
            <Phone className="size-3.5" /> {detail.phone}
          </a>
        )}
      </div>
      {detail.description && <p className="text-[0.8125rem] leading-relaxed text-ink-soft">{detail.description}</p>}

      {detail.photoUrls.length > 0 && (
        <div>
          <p className="mb-2 font-label text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-muted">The installation, on site</p>
          <div className="grid grid-cols-3 gap-1.5">
            {detail.photoUrls.slice(0, 6).map((url, index) => (
              <div key={url} className="aspect-square overflow-hidden rounded-lg bg-sand">
                <Photo src={url} alt={`${detail.name} - photograph ${index + 1} of the ARTINU installation`} thumbnail className="size-full" />
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="mb-2 font-label text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-muted">On display</p>
        {isLoading ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> Loading…</p>
        ) : detail.installations.length === 0 ? (
          <p className="text-sm text-muted">No photographs are recorded here yet.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {detail.installations.slice(0, 6).map((item) => (
                <Link key={item.id} to={to(`/p/${item.artwork.id}`)} className="block bg-ink p-[3px] shadow-frame" title={`${item.artwork.title} - ${item.artist.name}`}>
                  <span className="block bg-[#f7f4ee] p-[6%]">
                    <Photo src={item.artwork.thumbnailUrl} variants={item.artwork.imageVariants} alt={item.artwork.title} thumbnail className="aspect-square w-full" />
                  </span>
                </Link>
              ))}
            </div>
            {detail.photographers.length > 0 && (
              <p className="mt-2 text-xs text-muted">
                By {detail.photographers.map((artist, index) => (
                  <React.Fragment key={artist.id}>
                    {index > 0 && ', '}
                    <Link to={`/artists/${artist.slug}`} className="font-medium text-ink hover:text-bronze">{artist.name}</Link>
                  </React.Fragment>
                ))}
              </p>
            )}
          </>
        )}
      </div>
      <Link to={`/in-spaces/${detail.slug}`} className="flex h-11 items-center justify-center gap-2 rounded-full bg-ink text-sm font-medium text-canvas hover:bg-ink-soft">
        Explore the artwork <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}

export default function ExploreMapPage() {
  const [category, setCategory] = React.useState<GalleryCategory | undefined>();
  const [q, setQ] = React.useState('');
  const search = useDebounced(q.trim(), 350);
  const [selected, setSelected] = React.useState<Selection | null>(null);
  const [focus, setFocus] = React.useState<MapFocus | null>(null);
  const [showResults, setShowResults] = React.useState(false);

  const map = useQuery({
    queryKey: ['community', 'map', category ?? 'all', search],
    queryFn: () => communityService.map({ category, q: search || undefined }),
    placeholderData: keepPreviousData,
  });
  const places = useQuery({
    queryKey: ['community', 'places', search],
    queryFn: () => communityService.places(search),
    enabled: search.length >= 3,
    staleTime: 600_000,
  });

  const photos = map.data?.photos ?? [];
  const locations = map.data?.locations ?? [];
  const selectedId = selected ? (selected.kind === 'photo' ? selected.photo.id : selected.location.id) : null;
  const fly = (lat: number, lng: number, zoom = 13) => setFocus({ lat, lng, zoom, key: Date.now() });

  return (
    <div className="space-y-4">
      <EntityMeta
        title="Explore Through Frames | ARTINU"
        description="A map of where ARTINU's photographs were taken, and the cafés, offices and homes where they hang."
        path="/community/explore"
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.9rem] uppercase leading-none tracking-[0.12em] text-ink sm:text-[2.2rem]">Explore through frames</h1>
          <p className="mt-2 text-sm text-muted">Where the photographs were taken, and where they hang now.</p>
        </div>
        <p className="text-xs text-subtle">
          {map.isFetching ? 'Updating…' : `${photos.length} photographs · ${locations.length} ARTINU ${locations.length === 1 ? 'space' : 'spaces'}`}
        </p>
      </div>

      <div className="relative h-[calc(100vh-12rem)] min-h-[480px] overflow-hidden rounded-2xl border border-line-soft shadow-card">
        <MapView
          photos={photos}
          locations={locations}
          selectedId={selectedId}
          focus={focus}
          onPhoto={(photo) => setSelected({ kind: 'photo', photo })}
          onLocation={(location) => setSelected({ kind: 'location', location })}
          className="absolute inset-0 z-0"
        />

        <div className="pointer-events-none absolute inset-x-3 top-3 z-[500] flex flex-col gap-2 sm:right-auto sm:w-[360px]">
          <div className="pointer-events-auto relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setShowResults(true);
              }}
              onFocus={() => setShowResults(true)}
              placeholder="Search a city, a place or a photographer"
              aria-label="Search the map"
              className="h-11 w-full rounded-full border border-line bg-surface/95 pl-10 pr-10 text-sm shadow-card backdrop-blur placeholder:text-subtle focus:border-bronze/50 focus:outline-none"
            />
            {q && (
              <button onClick={() => { setQ(''); setShowResults(false); }} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink">
                <X className="size-4" />
              </button>
            )}
            {showResults && search.length >= 2 && (
              <div className="absolute inset-x-0 top-12 max-h-72 overflow-y-auto rounded-2xl border border-line-soft bg-surface p-2 shadow-lifted">
                {locations.slice(0, 4).map((location) => (
                  <button key={location.id} onClick={() => { fly(location.latitude, location.longitude, 15); setSelected({ kind: 'location', location }); setShowResults(false); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-sand-soft">
                    <span className="inline-flex size-6 items-center justify-center rounded-full border-2 border-bronze text-[0.55rem] font-semibold text-bronze-deep">{monogram(location.name)}</span>
                    <span className="truncate">{location.name}</span>
                    <span className="ml-auto text-xs text-muted">{location.city}</span>
                  </button>
                ))}
                {photos.slice(0, 4).map((photo) => (
                  <button key={photo.id} onClick={() => { fly(photo.latitude, photo.longitude, 14); setSelected({ kind: 'photo', photo }); setShowResults(false); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-sand-soft">
                    <img src={photo.thumbnailUrl} alt="" className="size-6 rounded object-cover" />
                    <span className="truncate">{photo.title}</span>
                    <span className="ml-auto truncate text-xs text-muted">{photo.artist.name}</span>
                  </button>
                ))}
                {(places.data ?? []).map((place) => (
                  <button key={`${place.latitude},${place.longitude}`} onClick={() => { fly(place.latitude, place.longitude, 12); setShowResults(false); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-sand-soft">
                    <MapPin className="size-4 shrink-0 text-muted" />
                    <span className="truncate">{place.label}</span>
                  </button>
                ))}
                {places.isFetching && <p className="flex items-center gap-2 px-3 py-2 text-xs text-muted"><Loader2 className="size-3.5 animate-spin" /> Looking up places…</p>}
                {!places.isFetching && !locations.length && !photos.length && !(places.data ?? []).length && <p className="px-3 py-2 text-xs text-muted">Nothing found for “{search}”.</p>}
              </div>
            )}
          </div>
          <div className="pointer-events-auto flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            {[undefined, ...GALLERY_CATEGORIES].map((value) => (
              <button
                key={value ?? 'all'}
                onClick={() => setCategory(value)}
                className={cn(
                  'whitespace-nowrap rounded-full border px-3 py-1.5 text-xs shadow-subtle backdrop-blur transition-colors',
                  category === value ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface/95 text-ink-soft hover:text-ink',
                )}
              >
                {value ? GALLERY_CATEGORY_LABELS[value] : 'All'}
              </button>
            ))}
          </div>
        </div>

        <div className="absolute bottom-3 left-3 z-[500] hidden items-center gap-3 rounded-full border border-line-soft bg-surface/95 px-3.5 py-2 text-[0.6875rem] text-ink-soft shadow-subtle backdrop-blur sm:flex">
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-[3px] border-[1.5px] border-ink bg-surface" /> Photographs</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full border-2 border-bronze bg-surface" /> ARTINU spaces</span>
        </div>

        {selected && (
          <aside className="absolute inset-x-3 bottom-3 z-[600] max-h-[62%] overflow-y-auto rounded-2xl border border-line-soft bg-surface p-4 shadow-lifted sm:inset-x-auto sm:bottom-3 sm:right-3 sm:top-3 sm:max-h-none sm:w-[350px]">
            <button onClick={() => setSelected(null)} aria-label="Close" className="absolute right-3 top-3 z-10 inline-flex size-8 items-center justify-center rounded-full bg-surface/90 text-ink-soft shadow-subtle hover:text-ink">
              <X className="size-4" />
            </button>
            {selected.kind === 'photo' ? <PhotoPreview photo={selected.photo} /> : <LocationPanel location={selected.location} />}
          </aside>
        )}

        {map.isError && (
          <p className="absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 rounded-full bg-surface px-4 py-2 text-sm text-danger shadow-card">
            The map could not load. <button onClick={() => void map.refetch()} className="underline">Try again</button>
          </p>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-subtle">
        <ExternalLink className="size-3.5" /> Photographers pin their work from their Studio; a photograph's location is looked up when they enter one.
      </p>
    </div>
  );
}
