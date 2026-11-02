import {
  DISCOVERY_GROUPS,
  DISCOVERY_GROUP_LABELS,
  GALLERY_CATEGORIES,
  GALLERY_CATEGORY_LABELS,
  type DiscoveryGroup,
  type GalleryCategory,
} from '@artinu/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ArrowRight, Loader2, MapPin, Search, X } from 'lucide-react';
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { EntityMeta } from '@/components/seo';
import { EmptyState, ErrorState } from '@/components/ui/display';
import { Input } from '@/components/ui/input';
import { useDebounced } from '@/hooks/useDebounced';
import { cn } from '@/lib/utils';
import { communityService } from '@/services/community.service';
import { PhotographerCard } from '@/features/community/components/cards';

/** Discover: search and filters, or - with none set - the recommendation shelves. */
export default function DiscoverPage() {
  const [params, setParams] = useSearchParams();
  const group = (DISCOVERY_GROUPS as readonly string[]).includes(params.get('group') ?? '') ? (params.get('group') as DiscoveryGroup) : undefined;
  const category = (GALLERY_CATEGORIES as readonly string[]).includes(params.get('category') ?? '') ? (params.get('category') as GalleryCategory) : undefined;
  const [q, setQ] = React.useState(params.get('q') ?? '');
  const [city, setCity] = React.useState(params.get('city') ?? '');
  const search = useDebounced(q.trim(), 300);
  const place = useDebounced(city.trim(), 300);
  const filtered = Boolean(group || category || search || place);

  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const shelves = useQuery({ queryKey: ['community', 'shelves'], queryFn: communityService.shelves, enabled: !filtered, staleTime: 60_000 });
  const results = useInfiniteQuery({
    queryKey: ['community', 'photographers', group, category, search, place],
    queryFn: ({ pageParam }) =>
      communityService.photographers({ group, category, q: search || undefined, city: place || undefined, page: pageParam, pageSize: 18 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    enabled: filtered,
  });
  const photographers = results.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="space-y-6">
      <EntityMeta title="Discover photographers | ARTINU" description="Find ARTINU photographers by city, by what they shoot, or by name - and follow their work." path="/community/discover" />
      <div>
        <h1 className="font-display text-3xl leading-tight text-ink">Discover photographers</h1>
        <p className="mt-1 text-sm text-muted">Every photographer here has published work on ARTINU. Follow the ones whose eye you trust.</p>
      </div>

      <div className="space-y-3 rounded-2xl border border-line-soft bg-surface p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search by name, genre or code" icon={<Search />} aria-label="Search photographers" />
          <Input value={city} onChange={(event) => setCity(event.target.value)} placeholder="City" icon={<MapPin />} aria-label="Filter by city" />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {[undefined, ...GALLERY_CATEGORIES].map((value) => (
            <button
              key={value ?? 'all'}
              onClick={() => setParam('category', value)}
              className={cn(
                'whitespace-nowrap rounded-full border px-3 py-1.5 text-xs transition-colors',
                category === value ? 'border-ink bg-ink text-canvas' : 'border-line text-ink-soft hover:border-ink/40 hover:text-ink',
              )}
            >
              {value ? GALLERY_CATEGORY_LABELS[value] : 'All categories'}
            </button>
          ))}
        </div>
        {group && (
          <button onClick={() => setParam('group', undefined)} className="inline-flex items-center gap-1.5 rounded-full bg-bronze-soft px-3 py-1.5 text-xs font-medium text-bronze-deep">
            {DISCOVERY_GROUP_LABELS[group]} <X className="size-3.5" />
          </button>
        )}
      </div>

      {!filtered ? (
        shelves.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2">{[0, 1, 2, 3].map((index) => <div key={index} className="h-72 animate-pulse rounded-2xl bg-sand-soft" />)}</div>
        ) : shelves.isError ? (
          <ErrorState error={shelves.error} onRetry={() => void shelves.refetch()} />
        ) : (
          <div className="space-y-9">
            {(shelves.data ?? []).map((shelf) => (
              <section key={shelf.group} aria-labelledby={`shelf-${shelf.group}`}>
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <h2 id={`shelf-${shelf.group}`} className="font-display text-xl text-ink">{shelf.label}</h2>
                  {shelf.total > shelf.photographers.length && (
                    <button onClick={() => setParam('group', shelf.group)} className="inline-flex items-center gap-1 text-sm text-muted hover:text-bronze">
                      All {shelf.total} <ArrowRight className="size-3.5" />
                    </button>
                  )}
                </div>
                <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
                  {shelf.photographers.map((photographer) => (
                    <PhotographerCard key={photographer.id} photographer={photographer} className="w-[272px] shrink-0 snap-start" />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      ) : results.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">{[0, 1, 2, 3].map((index) => <div key={index} className="h-72 animate-pulse rounded-2xl bg-sand-soft" />)}</div>
      ) : results.isError ? (
        <ErrorState error={results.error} onRetry={() => void results.refetch()} />
      ) : photographers.length === 0 ? (
        <EmptyState title="No photographers match" description="Try a different city, category or name." />
      ) : (
        <>
          <p className="text-sm text-muted">{results.data?.pages[0]?.total} photographers</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {photographers.map((photographer) => <PhotographerCard key={photographer.id} photographer={photographer} />)}
          </div>
          {results.hasNextPage && (
            <div className="flex justify-center">
              <button
                onClick={() => void results.fetchNextPage()}
                disabled={results.isFetchingNextPage}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-line-strong px-5 text-sm font-medium text-ink hover:bg-sand-soft"
              >
                {results.isFetchingNextPage && <Loader2 className="size-4 animate-spin" />} More photographers
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
