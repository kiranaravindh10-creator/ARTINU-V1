import { GALLERY_CATEGORY_LABELS } from '@artinu/shared';
import { useQuery } from '@tanstack/react-query';
import { Camera, ChartSpline, Frame, MapPinned, Sparkles, UserPlus, Users } from 'lucide-react';
import * as React from 'react';
import { Link } from 'react-router-dom';
import { Block, PageHeader } from '@/components/layout/DashboardShell';
import { RankBars, TrendChart } from '@/components/charts/charts';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/display';
import { StatGrid, StatTile } from '@/components/ui/stat';
import { cn } from '@/lib/utils';
import { communityAdminService } from '@/services/community.service';

const RANGES = [7, 30, 90, 365] as const;

/** The CEO's view of the photographer community - every figure counted from rows. */
export default function ConsoleCommunityInsightsPage() {
  const [days, setDays] = React.useState<(typeof RANGES)[number]>(30);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['console', 'community-insights', days], queryFn: () => communityAdminService.insights(days) });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ChartSpline}
        eyebrow="Spaces & community"
        title="Community insights"
        description="Photographer engagement, growth and where ARTINU hangs. Counted live from the community's own records."
        actions={
          <div className="flex gap-1 rounded-full border border-line-soft bg-surface p-1">
            {RANGES.map((value) => (
              <button key={value} onClick={() => setDays(value)} className={cn('rounded-full px-3 py-1.5 text-xs font-medium', days === value ? 'bg-ink text-canvas' : 'text-ink-soft hover:text-ink')}>
                {value === 365 ? '1 year' : `${value} days`}
              </button>
            ))}
          </div>
        }
      />
      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-24 rounded-2xl" />)}</div>
      ) : isError || !data ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <StatGrid columns={4}>
            <StatTile icon={Users} label="Photographers" value={data.totals.photographers} hint={`${data.totals.newRegistrations} joined in ${days} days`} />
            <StatTile icon={Camera} label={`Active, ${days} days`} value={data.totals.activePhotographers} hint={`${data.totals.weeklyActivePhotographers} this week`} />
            <StatTile icon={Sparkles} label="Appreciations" value={data.totals.appreciations} hint={`${data.totals.appreciationsInRange} in ${days} days`} />
            <StatTile icon={UserPlus} label="Follows" value={data.totals.follows} hint={`${data.totals.comments} comments`} />
            <StatTile label={`Photographs uploaded, ${days} days`} value={data.totals.photographsUploaded} hint={`${data.totals.photographsApproved} published in all`} />
            <StatTile icon={Frame} label="Photographs on display" value={data.totals.installations} />
            <StatTile icon={MapPinned} label="Partner locations" value={data.totals.partnerLocations} />
            <StatTile label="Cities" value={data.totals.cities} />
          </StatGrid>

          <div className="grid gap-6 lg:grid-cols-2">
            <Block label="Community growth" hint="New photographers per week">
              <TrendChart data={data.registrationsTrend} height={200} />
            </Block>
            <Block label="Appreciations" hint="Per week, signed in and not">
              <TrendChart data={data.appreciationsTrend} height={200} />
            </Block>
            <Block label="Uploads" hint="Photographs uploaded per week">
              <TrendChart data={data.uploadsTrend} height={200} />
            </Block>
            <Block label="What the community shoots" hint="Published photographs by category">
              <RankBars data={data.categoryMix.map((entry) => ({ label: GALLERY_CATEGORY_LABELS[entry.category], value: entry.count })).sort((a, b) => b.value - a.value)} />
            </Block>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Block label="Most appreciated photographs" hint="All time">
              {data.mostAppreciated.length === 0 ? (
                <EmptyState title="No appreciations yet" />
              ) : (
                <ol className="space-y-2">
                  {data.mostAppreciated.map((item, index) => (
                    <li key={item.id} className="flex items-center gap-3">
                      <span className="w-5 text-right font-display text-sm text-subtle">{index + 1}</span>
                      <img src={item.thumbnailUrl} alt="" className="size-10 rounded-lg object-cover" />
                      <Link to={`/community/p/${item.id}`} target="_blank" className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink hover:text-bronze">{item.title}</p>
                        <p className="truncate text-xs text-muted">{item.artistName}</p>
                      </Link>
                      <span className="text-sm tabular-nums text-ink">{item.appreciations}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Block>
            <Block label="Most active photographers" hint={`Uploads, appreciations received and comments - ${days} days`}>
              {data.mostActive.length === 0 ? (
                <EmptyState title="No activity in this period" />
              ) : (
                // Scrolls sideways inside its block on a phone, like every other
                // table (ui/table.tsx) - it ran 55px off a 320px screen.
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-[0.1em] text-subtle">
                        <th className="pb-2 font-medium">Photographer</th>
                        <th className="pb-2 text-right font-medium">Uploads</th>
                        <th className="pb-2 text-right font-medium">Appreciated</th>
                        <th className="pb-2 text-right font-medium">Comments</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-soft">
                      {data.mostActive.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2"><Link to={`/artists/${row.slug}`} target="_blank" className="text-ink hover:text-bronze">{row.name}</Link></td>
                          <td className="py-2 text-right tabular-nums">{row.uploads}</td>
                          <td className="py-2 text-right tabular-nums">{row.appreciationsReceived}</td>
                          <td className="py-2 text-right tabular-nums">{row.comments}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Block>
          </div>

          <Block label="Geographic coverage" hint="Active locations and photographs on display, by city">
            {data.coverage.length === 0 ? (
              <EmptyState title="No active locations yet" />
            ) : (
              <RankBars data={data.coverage.map((row) => ({ label: row.city, value: row.installations, sublabel: `${row.locations} ${row.locations === 1 ? 'location' : 'locations'}` }))} emptyLabel="Nothing on display yet" />
            )}
          </Block>
        </>
      )}
    </div>
  );
}
