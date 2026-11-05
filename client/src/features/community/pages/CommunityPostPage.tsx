import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EntityMeta } from '@/components/seo';
import { ErrorState } from '@/components/ui/display';
import { communityService } from '@/services/community.service';
import { PostCard, PostCardSkeleton } from '@/features/community/components/cards';
import { useCommunityPath } from '@/features/community/base';

/** One photograph with its conversation open. Opening it counts a view. */
export default function CommunityPostPage() {
  const to = useCommunityPath();
  const { artworkId = '' } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['community', 'post', artworkId],
    queryFn: () => communityService.post(artworkId),
    retry: false,
  });

  return (
    <div className="space-y-4">
      <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(to()))} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Back
      </button>
      {isLoading ? (
        <PostCardSkeleton />
      ) : isError || !data ? (
        <ErrorState title="This photograph is not available" description="It may have been unpublished." error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <EntityMeta
            title={`${data.title} by ${data.artist.name} | ARTINU`}
            description={data.caption ?? `A photograph by ${data.artist.name} in the ARTINU community.`}
            path={`/community/p/${data.id}`}
            image={data.imageUrl}
            imageAlt={data.title}
            ogType="article"
          />
          <PostCard post={data} priority openComments />
          <p className="text-center text-sm text-muted">
            More from{' '}
            <Link to={`/artists/${data.artist.slug}`} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-bronze">
              {data.artist.name}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
