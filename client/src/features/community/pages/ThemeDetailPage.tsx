import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, Check, Loader2, Plus } from 'lucide-react';
import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { EntityMeta } from '@/components/seo';
import { EmptyState, ErrorState } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { useAuth } from '@/contexts/AuthContext';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { communityService } from '@/services/community.service';
import { PostCard } from '@/features/community/components/cards';
import { ThemeStatus, themeDates } from '@/features/community/pages/ThemesPage';
import { useCommunityPath } from '@/features/community/base';

const MAX_ENTRIES = 3;

/** A photographer's own published work, to enter in an open theme. */
function EnterPanel({ themeId, entered }: { themeId: string; entered: string[] }) {
  const queryClient = useQueryClient();
  const { data: photographs, isLoading } = useQuery({ queryKey: ['community', 'my-published'], queryFn: communityService.myPublished });
  const [note, setNote] = React.useState('');
  const enter = useMutation({
    mutationFn: (artworkId: string) => communityService.enterTheme(themeId, artworkId, note.trim() || undefined),
    onSuccess: () => {
      toast.success('Entered - good luck.');
      setNote('');
      void queryClient.invalidateQueries({ queryKey: ['community', 'theme'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const withdraw = useMutation({
    mutationFn: (artworkId: string) => communityService.withdrawEntry(themeId, artworkId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['community', 'theme'] }),
    onError: (error) => toast.error(errorMessage(error)),
  });
  const full = entered.length >= MAX_ENTRIES;

  return (
    <section className="space-y-3 rounded-2xl border border-bronze/20 bg-bronze-soft/40 p-4">
      <div>
        <h2 className="font-display text-xl text-ink">Enter your photographs</h2>
        <p className="text-sm text-muted">
          Up to {MAX_ENTRIES}, from your published work. {entered.length > 0 && `You have entered ${entered.length}.`}
        </p>
      </div>
      <input
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, 280))}
        placeholder="A line about your entry (optional)"
        className="h-10 w-full rounded-xl border border-line bg-surface px-3.5 text-sm placeholder:text-subtle focus:border-bronze/50 focus:outline-none"
      />
      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> Your portfolio…</p>
      ) : !photographs?.length ? (
        <p className="text-sm text-muted">You need a published photograph to enter. <Link to="/studio/upload" className="font-medium text-ink underline underline-offset-4">Upload one</Link>.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photographs.map((photo) => {
            const isEntered = entered.includes(photo.id);
            return (
              <button
                key={photo.id}
                type="button"
                disabled={(!isEntered && full) || enter.isPending || withdraw.isPending}
                onClick={() => (isEntered ? withdraw.mutate(photo.id) : enter.mutate(photo.id))}
                className={cn(
                  'group relative aspect-square overflow-hidden rounded-xl border-2 transition-all disabled:cursor-not-allowed disabled:opacity-40',
                  isEntered ? 'border-bronze' : 'border-transparent hover:border-line-strong',
                )}
                title={isEntered ? `Withdraw “${photo.title}”` : `Enter “${photo.title}”`}
              >
                <Photo src={photo.thumbnailUrl} variants={photo.imageVariants} alt={photo.title} thumbnail className="size-full" />
                <span className={cn('absolute right-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-full', isEntered ? 'bg-bronze text-white' : 'bg-surface/90 text-ink opacity-0 group-hover:opacity-100')}>
                  {isEntered ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function ThemeDetailPage() {
  const to = useCommunityPath();
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['community', 'theme', slug],
    queryFn: () => communityService.theme(slug),
    retry: false,
  });

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-sand-soft" />;
  if (isError || !data) return <ErrorState title="This theme is not available" error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <EntityMeta title={`${data.title} - weekly theme | ARTINU`} description={data.description ?? `ARTINU photography theme: ${data.title}.`} path={`/community/themes/${data.slug}`} image={data.coverUrl} />
      <Link to={to('/themes')} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All themes
      </Link>
      <header className="overflow-hidden rounded-2xl border border-line-soft bg-surface">
        {data.coverUrl && <Photo src={data.coverUrl} alt={data.title} className="aspect-[3/1] w-full" />}
        <div className="space-y-2 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <ThemeStatus theme={data} />
            <span className="inline-flex items-center gap-1 text-xs text-muted"><CalendarDays className="size-3.5" /> {themeDates(data)}</span>
          </div>
          <h1 className="font-display text-3xl text-ink">{data.title}</h1>
          {data.description && <p className="text-sm leading-relaxed text-ink-soft">{data.description}</p>}
        </div>
      </header>

      {data.active && user?.role === 'artist' && <EnterPanel themeId={data.id} entered={data.mySubmissions} />}
      {data.active && !user && (
        <p className="rounded-2xl border border-line-soft bg-surface p-4 text-sm text-muted">
          Photographers: <Link to={`/signin?next=/community/themes/${data.slug}`} className="font-medium text-ink underline underline-offset-4">sign in</Link> to enter your work.
        </p>
      )}

      <section className="space-y-4">
        <h2 className="font-display text-xl text-ink">Entries</h2>
        {data.entries.length === 0 ? (
          <EmptyState title="No entries yet" description={data.active ? 'Be the first to answer this theme.' : 'This theme had no entries.'} />
        ) : (
          <div className="space-y-6">
            {data.entries.map((entry) => (
              <div key={entry.id} className="space-y-2">
                {entry.note && <p className="px-1 text-sm italic text-muted">“{entry.note}”</p>}
                <PostCard post={entry.post} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
