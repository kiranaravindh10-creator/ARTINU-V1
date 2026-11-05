import { useQuery } from '@tanstack/react-query';
import { Eye, Frame, MessageCircle, Sparkles, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Block, PageHeader } from '@/components/layout/DashboardShell';
import { TrendChart } from '@/components/charts/charts';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/display';
import { StatGrid, StatTile } from '@/components/ui/stat';
import { communityService } from '@/services/community.service';
import { ActivityList } from '@/features/community/pages/ActivityPage';
import { CommunityBaseContext } from '@/features/community/base';

/** A photographer's own engagement - counted from real appreciations, follows and visits. */
export default function ArtistInsightsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['community', 'insights'], queryFn: communityService.insights });
  return (
    <div className="space-y-6">
      <PageHeader
        icon={Sparkles}
        title="Insights"
        description="How people respond to your photographs in the ARTINU community. Every number is a real person or visit."
        actions={<Link to="/studio/community" className="text-sm font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-bronze">Open the community</Link>}
      />
      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-24 rounded-2xl" />)}</div>
      ) : isError || !data ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <StatGrid columns={3}>
            <StatTile icon={Eye} label="Photograph views" value={data.views} hint={`Across ${data.photographs} published photographs`} />
            <StatTile icon={Sparkles} label="Appreciations" value={data.appreciations} hint={`${data.appreciationsThisWeek} this week`} />
            <StatTile icon={MessageCircle} label="Comments" value={data.comments} />
            <StatTile icon={Users} label="Followers" value={data.followers} hint={`${data.followersThisWeek} new this week`} />
            <StatTile icon={UserPlus} label="Profile visits" value={data.profileVisits} hint={`${data.profileVisitsThisWeek} this week · one per visitor per day`} />
            <StatTile icon={Frame} label="On display in spaces" value={data.installations} />
          </StatGrid>
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Block label="Appreciations" hint="Per week, last 8 weeks">
              <TrendChart data={data.appreciationTrend} height={200} />
            </Block>
            <Block label="Your most appreciated">
              {data.topPhotographs.length === 0 ? (
                <EmptyState title="Nothing published yet" action={<Link to="/studio/upload" className="text-sm underline">Upload a photograph</Link>} />
              ) : (
                <ol className="space-y-2.5">
                  {data.topPhotographs.map((photo) => (
                    <li key={photo.id}>
                      <Link to={`/studio/community/p/${photo.id}`} className="flex items-center gap-3 hover:text-bronze">
                        <img src={photo.thumbnailUrl} alt="" className="size-11 rounded-lg object-cover" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{photo.title}</span>
                        <span className="text-xs tabular-nums text-muted">{photo.appreciations} · {photo.views} views</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </Block>
          </div>
          <Block label="Recent activity">
            {data.recentActivity.length === 0 ? <EmptyState title="No activity yet" description="Appreciations, comments and new followers appear here." /> : (
              <CommunityBaseContext.Provider value="/studio/community">
                <ActivityList items={data.recentActivity} />
              </CommunityBaseContext.Provider>
            )}
          </Block>
        </>
      )}
    </div>
  );
}
