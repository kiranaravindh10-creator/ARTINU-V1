import { formatRelative, type ActivityItem } from '@artinu/shared';
import { useQuery } from '@tanstack/react-query';
import { Activity, MessageCircle, UserPlus, Lightbulb, Frame } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EntityMeta } from '@/components/seo';
import { EmptyState, ErrorState } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { useAuth } from '@/contexts/AuthContext';
import { communityService } from '@/services/community.service';
import { AppreciateMark } from '@/features/community/components/engagement';
import { useCommunityPath } from '@/features/community/base';

const ICONS = {
  appreciation: <AppreciateMark className="size-4" filled />,
  comment: <MessageCircle className="size-4" />,
  follow: <UserPlus className="size-4" />,
  installation: <Frame className="size-4" />,
  theme_submission: <Lightbulb className="size-4" />,
} satisfies Record<ActivityItem['kind'], React.ReactNode>;

export function ActivityList({ items }: { items: ActivityItem[] }) {
  const to = useCommunityPath();
  // The server writes public community addresses; inside the Studio they stay in the Studio.
  const href = (link: string) => (link.startsWith('/community') ? to(link.slice('/community'.length)) : link);
  return (
    <ol className="divide-y divide-line-soft overflow-hidden rounded-2xl border border-line-soft bg-surface">
      {items.map((item) => {
        const body = (
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-sand-soft text-bronze">{ICONS[item.kind]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug text-ink">{item.text}</p>
              <p className="mt-0.5 text-xs text-subtle">{formatRelative(item.at)}</p>
            </div>
            {item.artwork && (
              <span className="size-11 shrink-0 overflow-hidden rounded-lg bg-sand">
                <Photo src={item.artwork.thumbnailUrl} alt={item.artwork.title} thumbnail className="size-full" />
              </span>
            )}
          </div>
        );
        return (
          <li key={item.id}>
            {item.link ? <Link to={href(item.link)} className="block transition-colors hover:bg-canvas-soft">{body}</Link> : body}
          </li>
        );
      })}
    </ol>
  );
}

export default function ActivityPage() {
  const to = useCommunityPath();
  const { isAuthenticated } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['community', 'activity'],
    queryFn: communityService.activity,
    enabled: isAuthenticated,
  });
  return (
    <div className="space-y-6">
      <EntityMeta title="My activity | ARTINU" description="Your appreciations, comments, follows and theme entries." path="/community/activity" />
      <div>
        <h1 className="font-display text-3xl text-ink">My activity</h1>
        <p className="mt-1 text-sm text-muted">What you have appreciated, said and followed.</p>
      </div>
      {!isAuthenticated ? (
        <EmptyState
          icon={<Activity className="size-6" />}
          title="Sign in to see your activity"
          description="Appreciations you make without an account stay with this browser only."
          action={<Link to="/signin?next=/community/activity" className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-medium text-canvas">Sign in</Link>}
        />
      ) : isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-sand-soft" />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data?.length ? (
        <EmptyState icon={<Activity className="size-6" />} title="Nothing yet" description="Appreciate a photograph or follow a photographer and it shows up here." action={<Link to={to()} className="text-sm font-medium underline underline-offset-4">Open the feed</Link>} />
      ) : (
        <ActivityList items={data} />
      )}
    </div>
  );
}
