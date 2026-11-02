import {
  LOCATION_CATEGORIES,
  LOCATION_CATEGORY_LABELS,
  LOCATION_CATEGORY_PLURALS,
  type LocationCategory,
  type PublicLocation,
  type SpaceInstallation,
} from '@artinu/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, Frame as FrameIcon, LayoutGrid, MapPin, Square } from 'lucide-react';
import * as React from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { cn } from '@/lib/utils';
import { communityService } from '@/services/community.service';
import { InstalledFrame, fullAddress } from '@/features/community/components/GalleryFrame';
import { monogram } from '@/features/community/components/MapView';

const LAYOUTS = [
  { value: 'framed', label: 'Framed', icon: Square },
  { value: 'grid', label: 'Grid', icon: LayoutGrid },
  { value: 'space', label: 'By space', icon: Building2 },
  { value: 'city', label: 'By city', icon: MapPin },
] as const;
type Layout = (typeof LAYOUTS)[number]['value'];

function SpaceHeading({ location }: { location: Pick<PublicLocation, 'slug' | 'name' | 'category' | 'logoUrl'> & { address: string } }) {
  return (
    <Link to={`/in-spaces/${location.slug}`} className="group flex items-center gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-bronze bg-surface">
        {location.logoUrl ? (
          <img src={location.logoUrl} alt="" className="size-full object-contain p-1" />
        ) : (
          <span className="font-display text-sm text-bronze-deep">{monogram(location.name)}</span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block font-display text-xl text-ink group-hover:text-bronze">{location.name}</span>
        <span className="block truncate text-xs text-muted">
          {LOCATION_CATEGORY_LABELS[location.category]} · {location.address}
        </span>
      </span>
      <ArrowRight className="ml-auto size-4 shrink-0 text-muted group-hover:text-bronze" />
    </Link>
  );
}

export function SpaceCard({ location }: { location: PublicLocation }) {
  return (
    <Link to={`/in-spaces/${location.slug}`} className="group overflow-hidden rounded-2xl border border-line-soft bg-surface shadow-subtle transition-shadow hover:shadow-card">
      <div className="aspect-[16/9] overflow-hidden bg-sand">
        {location.coverUrl ? (
          <Photo src={location.coverUrl} alt={location.name} className="size-full transition-transform duration-700 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex size-full items-center justify-center font-display text-3xl text-bronze-deep">{monogram(location.name)}</div>
        )}
      </div>
      <div className="p-4">
        <p className="font-label text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-bronze">{LOCATION_CATEGORY_LABELS[location.category]}</p>
        <p className="mt-1 font-display text-xl text-ink group-hover:text-bronze">{location.name}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">{[location.addressLine1, location.addressLine2, location.city].filter(Boolean).join(', ')}</p>
        <p className="mt-2 text-xs text-subtle">
          {location.installationCount > 0
            ? `${location.installationCount} ${location.installationCount === 1 ? 'photograph' : 'photographs'} on display`
            : location.photoUrls.length > 0
              ? `${location.photoUrls.length} photographs of the installation`
              : 'Installation details coming soon'}
        </p>
      </div>
    </Link>
  );
}

export function InSpacesGallery({ compact = false }: { compact?: boolean }) {
  const [category, setCategory] = React.useState<LocationCategory | undefined>();
  const [layout, setLayout] = React.useState<Layout>('framed');
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['community', 'in-spaces', category ?? 'all'],
    queryFn: () => communityService.inSpaces({ category }),
  });
  const installations = data?.installations ?? [];

  const grouped = React.useMemo(() => {
    const byKey = new Map<string, { title: string; items: SpaceInstallation[] }>();
    for (const item of installations) {
      const key = layout === 'city' ? item.location.city : item.location.id;
      const entry = byKey.get(key) ?? { title: layout === 'city' ? item.location.city : item.location.name, items: [] };
      entry.items.push(item);
      byKey.set(key, entry);
    }
    return [...byKey.entries()];
  }, [installations, layout]);

  const framedGrid = compact ? 'grid gap-x-8 gap-y-12 sm:grid-cols-2' : 'grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3';
  const tightGrid = compact ? 'grid grid-cols-2 gap-x-4 gap-y-8' : 'grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4';

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {[undefined, ...LOCATION_CATEGORIES].map((value) => (
            <button
              key={value ?? 'all'}
              onClick={() => setCategory(value)}
              className={cn(
                'whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs transition-colors',
                category === value ? 'border-ink bg-ink text-canvas' : 'border-line text-ink-soft hover:border-ink/40 hover:text-ink',
              )}
            >
              {value ? LOCATION_CATEGORY_PLURALS[value] : 'All spaces'}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Layout" className="flex shrink-0 gap-1 rounded-full border border-line-soft bg-surface p-1">
          {LAYOUTS.map((option) => (
            <button
              key={option.value}
              role="radio"
              aria-checked={layout === option.value}
              onClick={() => setLayout(option.value)}
              className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors', layout === option.value ? 'bg-ink text-canvas' : 'text-ink-soft hover:text-ink')}
            >
              <option.icon className="size-3.5" /> {option.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className={framedGrid}>{[0, 1, 2].map((index) => <div key={index} className="aspect-[4/5] animate-pulse rounded bg-sand-soft" />)}</div>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : installations.length === 0 ? (
        <div className="space-y-8">
          <EmptyState
            icon={<FrameIcon className="size-6" />}
            title={category ? `No photographs are recorded in ${LOCATION_CATEGORY_PLURALS[category].toLowerCase()} yet` : 'No installations are published yet'}
            description="Each photograph shown here is recorded by ARTINU once it is on a real wall - nothing is listed before then."
          />
          {(data?.locations ?? []).length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-2xl text-ink">ARTINU spaces</h2>
              <div className={compact ? 'grid gap-4 sm:grid-cols-2' : 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3'}>
                {data!.locations.map((location) => <SpaceCard key={location.id} location={location} />)}
              </div>
            </section>
          )}
        </div>
      ) : layout === 'framed' ? (
        <div className={framedGrid}>{installations.map((item) => <InstalledFrame key={item.id} item={item} />)}</div>
      ) : layout === 'grid' ? (
        <div className={tightGrid}>{installations.map((item) => <InstalledFrame key={item.id} item={item} size="compact" />)}</div>
      ) : (
        <div className="space-y-14">
          {grouped.map(([key, group]) => (
            <section key={key} className="space-y-6">
              {layout === 'space' ? (
                <SpaceHeading location={{ ...group.items[0]!.location, logoUrl: (data?.locations ?? []).find((location) => location.id === key)?.logoUrl ?? null, address: fullAddress(group.items[0]!.location) }} />
              ) : (
                <h2 className="flex items-center gap-2 font-display text-2xl text-ink">
                  <MapPin className="size-5 text-bronze" /> {group.title}
                  <span className="text-sm text-muted">· {group.items.length} {group.items.length === 1 ? 'photograph' : 'photographs'}</span>
                </h2>
              )}
              <div className={tightGrid}>
                {group.items.map((item) => <InstalledFrame key={item.id} item={item} size="compact" showSpace={layout === 'city'} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
