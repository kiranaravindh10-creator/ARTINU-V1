import { useQuery } from '@tanstack/react-query';
import { Bookmark } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EntityMeta } from '@/components/seo';
import { EmptyState, ErrorState } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { useAuth } from '@/contexts/AuthContext';
import { communityService } from '@/services/community.service';
import { useCommunityPath } from '@/features/community/base';

/** Collections: the photographs you saved - the same list as your wishlist. */
export default function SavedPage() {
  const to = useCommunityPath();
  const { isAuthenticated } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['community', 'saved'],
    queryFn: communityService.saved,
    enabled: isAuthenticated,
  });
  return (
    <div className="space-y-6">
      <EntityMeta title="Collections | ARTINU" description="The photographs you saved." path="/community/saved" />
      <div>
        <h1 className="font-display text-3xl text-ink">Collections</h1>
        <p className="mt-1 text-sm text-muted">Photographs you saved. Space owners can order any of them for their walls.</p>
      </div>
      {!isAuthenticated ? (
        <EmptyState
          icon={<Bookmark className="size-6" />}
          title="Sign in to keep a collection"
          action={<Link to="/signin?next=/community/saved" className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-medium text-canvas">Sign in</Link>}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((index) => <div key={index} className="aspect-square animate-pulse rounded-xl bg-sand-soft" />)}</div>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data?.length ? (
        <EmptyState icon={<Bookmark className="size-6" />} title="Nothing saved yet" description="Tap the bookmark on any photograph to keep it here." action={<Link to={to()} className="text-sm font-medium underline underline-offset-4">Open the feed</Link>} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {data.map((artwork) => (
            <Link key={artwork.id} to={to(`/p/${artwork.id}`)} className="group overflow-hidden rounded-xl border border-line-soft bg-surface">
              <div className="aspect-square overflow-hidden" style={{ backgroundColor: artwork.dominantColor }}>
                <Photo src={artwork.thumbnailUrl} variants={artwork.imageVariants} alt={artwork.title} thumbnail className="size-full transition-transform duration-500 group-hover:scale-105" />
              </div>
              <div className="p-2.5">
                <p className="truncate text-sm font-medium text-ink">{artwork.title}</p>
                <p className="truncate text-xs text-muted">{artwork.artist.name}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
