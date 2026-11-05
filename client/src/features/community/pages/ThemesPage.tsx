import { formatDate, type CommunityThemeSummary } from '@artinu/shared';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Lightbulb } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EntityMeta } from '@/components/seo';
import { EmptyState, ErrorState } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { cn } from '@/lib/utils';
import { communityService } from '@/services/community.service';
import { useCommunityPath } from '@/features/community/base';

export function themeDates(theme: Pick<CommunityThemeSummary, 'startsOn' | 'endsOn'>) {
  if (theme.startsOn && theme.endsOn) return `${formatDate(theme.startsOn)} – ${formatDate(theme.endsOn)}`;
  if (theme.startsOn) return `From ${formatDate(theme.startsOn)}`;
  if (theme.endsOn) return `Until ${formatDate(theme.endsOn)}`;
  return 'Open-ended';
}

export function ThemeStatus({ theme }: { theme: CommunityThemeSummary }) {
  const upcoming = !theme.active && theme.startsOn && theme.startsOn > new Date().toISOString().slice(0, 10);
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-1 text-[0.625rem] font-medium uppercase tracking-[0.1em]',
        theme.active ? 'bg-success-soft text-success' : upcoming ? 'bg-info-soft text-info' : 'bg-sand text-ink-soft',
      )}
    >
      {theme.active ? 'Open for entries' : upcoming ? 'Coming up' : 'Closed'}
    </span>
  );
}

export default function ThemesPage() {
  const to = useCommunityPath();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['community', 'themes'], queryFn: communityService.themes });
  return (
    <div className="space-y-6">
      <EntityMeta title="Weekly photography themes | ARTINU" description="A new theme to shoot for, every week. Enter your photographs and see what the community makes of it." path="/community/themes" />
      <div>
        <p className="flex items-center gap-2 font-label text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-bronze">
          <Lightbulb className="size-4" /> Weekly themes
        </p>
        <h1 className="mt-1 font-display text-3xl text-ink">Something to shoot for</h1>
        <p className="mt-1 text-sm text-muted">Each theme runs for a set time. Photographers enter photographs from their published work; the community appreciates the ones that answer it best.</p>
      </div>
      {isLoading ? (
        <div className="space-y-4">{[0, 1].map((index) => <div key={index} className="h-40 animate-pulse rounded-2xl bg-sand-soft" />)}</div>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data?.length ? (
        <EmptyState icon={<Lightbulb className="size-6" />} title="No themes yet" description="The next theme will be announced here and in your notifications." />
      ) : (
        <div className="space-y-4">
          {data.map((theme) => (
            <Link key={theme.id} to={to(`/themes/${theme.slug}`)} className="group flex overflow-hidden rounded-2xl border border-line-soft bg-surface shadow-subtle transition-shadow hover:shadow-card">
              {theme.coverUrl && (
                <div className="hidden w-40 shrink-0 sm:block">
                  <Photo src={theme.coverUrl} alt={theme.title} className="size-full" />
                </div>
              )}
              <div className="flex-1 space-y-2 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <ThemeStatus theme={theme} />
                  <span className="inline-flex items-center gap-1 text-xs text-muted">
                    <CalendarDays className="size-3.5" /> {themeDates(theme)}
                  </span>
                </div>
                <h2 className="font-display text-2xl text-ink group-hover:text-bronze">{theme.title}</h2>
                {theme.description && <p className="text-sm leading-relaxed text-ink-soft">{theme.description}</p>}
                <p className="text-xs text-subtle">{theme.submissions} {theme.submissions === 1 ? 'entry' : 'entries'}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
