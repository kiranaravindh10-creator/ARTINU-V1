import { FEED_TABS, FEED_TAB_LABELS, GALLERY_CATEGORIES, GALLERY_CATEGORY_LABELS, type FeedTab, type GalleryCategory } from '@artinu/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2, LocateFixed, UserPlus } from 'lucide-react';
import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EntityMeta } from '@/components/seo';
import { EmptyState, ErrorState } from '@/components/ui/display';
import { cn } from '@/lib/utils';
import { communityService } from '@/services/community.service';
import { PostCard, PostCardSkeleton } from '@/features/community/components/cards';
import { AppreciateMark } from '@/features/community/components/engagement';
import { useCommunityPath } from '@/features/community/base';

type Position = { lat: number; lng: number };

/** The feed: five ways in, one photograph at a time, loaded as you scroll. */
export default function CommunityFeedPage() {
  const to = useCommunityPath();
  const [params, setParams] = useSearchParams();
  const tab = (FEED_TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as FeedTab) : 'for_you';
  const category = (GALLERY_CATEGORIES as readonly string[]).includes(params.get('category') ?? '') ? (params.get('category') as GalleryCategory) : undefined;
  const [position, setPosition] = React.useState<Position | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [locationError, setLocationError] = React.useState<string | null>(null);

  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const query = useInfiniteQuery({
    queryKey: ['community', 'feed', tab, category ?? 'all', tab === 'nearby' ? position : null],
    queryFn: ({ pageParam }) =>
      communityService.feed({ tab, page: pageParam, pageSize: 10, category, ...(tab === 'nearby' && position ? position : {}) }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
  });

  const posts = query.data?.pages.flatMap((page) => page.items) ?? [];
  const firstPage = query.data?.pages[0];

  // Re-armed after every page, so a sentinel still in view after loading fires again.
  const sentinel = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const node = sentinel.current;
    if (!node || !query.hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !query.isFetchingNextPage) void query.fetchNextPage();
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [query.hasNextPage, query.isFetchingNextPage, posts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setLocationError('This browser cannot share a location.');
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setPosition({ lat: Number(result.coords.latitude.toFixed(4)), lng: Number(result.coords.longitude.toFixed(4)) });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationError('Location was not shared. Allow it in your browser to see photographs taken near you.');
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  };

  return (
    <div className="space-y-5">
      <EntityMeta title="Community | ARTINU" description="Photographs from ARTINU's photographers - appreciate the ones that move you." path="/community" />
      <div>
        <p className="flex items-center gap-2 font-label text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-bronze">
          <AppreciateMark className="size-4" filled /> The ARTINU community
        </p>
        <h1 className="mt-1 font-display text-3xl leading-tight text-ink sm:text-[2.125rem]">Photographs worth stopping for</h1>
      </div>

      <div className="sticky top-[57px] z-30 -mx-4 space-y-3 bg-canvas/95 px-4 pb-3 pt-1 backdrop-blur lg:top-0">
        <div role="tablist" aria-label="Feed" className="flex gap-1 overflow-x-auto rounded-full border border-line-soft bg-surface p-1 [scrollbar-width:none]">
          {FEED_TABS.map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              onClick={() => setParam('tab', value === 'for_you' ? undefined : value)}
              className={cn(
                'flex-1 whitespace-nowrap rounded-full px-3.5 py-2 text-[0.8125rem] font-medium transition-colors',
                tab === value ? 'bg-ink text-canvas shadow-subtle' : 'text-ink-soft hover:text-ink',
              )}
            >
              {FEED_TAB_LABELS[value]}
            </button>
          ))}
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
              {value ? GALLERY_CATEGORY_LABELS[value] : 'All'}
            </button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <div className="space-y-6">
          <PostCardSkeleton />
          <PostCardSkeleton />
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : firstPage?.needsSignIn ? (
        <EmptyState
          icon={<UserPlus className="size-6" />}
          title="Follow photographers to fill this feed"
          description="Sign in, follow the photographers whose work you love, and their new photographs collect here."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/signin?next=/community?tab=following" className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-medium text-canvas">Sign in</Link>
              <Link to={to('/discover')} className="inline-flex h-10 items-center rounded-full border border-line-strong px-5 text-sm font-medium text-ink">Discover photographers</Link>
            </div>
          }
        />
      ) : firstPage?.needsLocation ? (
        <EmptyState
          icon={<LocateFixed className="size-6" />}
          title="See photographs taken near you"
          description={locationError ?? 'Share your location once - it is used for this list only and never stored.'}
          action={
            <button onClick={locate} disabled={locating} className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-canvas disabled:opacity-60">
              {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />} Use my location
            </button>
          }
        />
      ) : posts.length === 0 ? (
        <EmptyState
          title={tab === 'following' ? 'Nothing new from the photographers you follow' : 'No photographs here yet'}
          description={
            tab === 'nearby' ? 'No pinned photographs within 100 km yet.' : tab === 'featured' ? 'Featured photographs appear here as ARTINU selects them.' : 'Try another category.'
          }
          action={<Link to={to('/discover')} className="text-sm font-medium text-ink underline underline-offset-4">Discover photographers</Link>}
        />
      ) : (
        <div className="space-y-6">
          {posts.map((post, index) => (
            <PostCard key={post.id} post={post} priority={index < 2} />
          ))}
          <div ref={sentinel} aria-hidden="true" />
          {query.isFetchingNextPage && (
            <p className="flex items-center justify-center gap-2 py-4 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" /> More photographs…
            </p>
          )}
          {!query.hasNextPage && posts.length > 3 && <p className="py-6 text-center text-sm text-subtle">You have seen everything here. Try another tab.</p>}
        </div>
      )}
    </div>
  );
}
