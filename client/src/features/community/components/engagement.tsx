import { formatNumber, formatRelative, type AppreciationState, type CommunityComment } from '@artinu/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Loader2, Send, Share2, Trash2, UserCheck, UserPlus } from 'lucide-react';
import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/display';
import { useAuth } from '@/contexts/AuthContext';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { communityService } from '@/services/community.service';

export const formatCount = (value: number) =>
  value >= 10_000 ? `${Math.round(value / 1000)}k` : value >= 1000 ? `${(value / 1000).toFixed(1)}k` : formatNumber(value);

/** Sends a signed-out visitor to sign in, and back here afterwards. */
export function useSignInPrompt() {
  const navigate = useNavigate();
  const location = useLocation();
  return React.useCallback(
    (reason: string) =>
      toast(reason, {
        action: { label: 'Sign in', onClick: () => navigate(`/signin?next=${encodeURIComponent(location.pathname + location.search)}`) },
      }),
    [location.pathname, location.search, navigate],
  );
}

// ── APPRECIATE ──────────────────────────────────────────────────────────────

/** The APPRECIATE mark: a viewfinder's four corners around a point of light. */
export function AppreciateMark({ filled = false, className }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M12 7.4l1.3 3.3 3.3 1.3-3.3 1.3-1.3 3.3-1.3-3.3-3.3-1.3 3.3-1.3z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Writes a settled appreciation into every cached copy of the photograph - feed
 * pages, the post, map photos, the gallery's count - so a page revisited inside
 * the cache window shows it instead of the state from before the click.
 */
function rememberAppreciation(queryClient: QueryClient, result: AppreciationState) {
  queryClient.setQueryData(['community', 'appreciation', result.artworkId], result);
  const patch = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      const next = value.map(patch);
      return next.some((item, index) => item !== value[index]) ? next : value;
    }
    if (!value || typeof value !== 'object') return value;
    const record = value as Record<string, unknown>;
    if (record.id === result.artworkId && typeof record.appreciations === 'number' && typeof record.appreciated === 'boolean') {
      return { ...record, appreciated: result.appreciated, appreciations: result.count };
    }
    const entries = Object.entries(record).map(([key, item]) => [key, patch(item)] as const);
    return entries.some(([key, item]) => item !== record[key]) ? Object.fromEntries(entries) : value;
  };
  queryClient.setQueriesData({ queryKey: ['community'] }, patch);
}

/** One photograph's appreciation: optimistic, reconciled with the server, live. */
export function useAppreciation(artworkId: string, initial: { appreciated: boolean; count: number }) {
  const queryClient = useQueryClient();
  const [state, setState] = React.useState(initial);
  const busy = React.useRef(false);

  React.useEffect(() => setState(initial), [artworkId, initial.appreciated, initial.count]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    const onLive = (event: Event) => {
      const detail = (event as CustomEvent<{ artworkId: string; count: number }>).detail;
      if (detail?.artworkId === artworkId) setState((current) => ({ ...current, count: detail.count }));
    };
    window.addEventListener('artinu:community-appreciation', onLive);
    return () => window.removeEventListener('artinu:community-appreciation', onLive);
  }, [artworkId]);

  const toggle = React.useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const next = !state.appreciated;
    setState((current) => ({ appreciated: next, count: Math.max(0, current.count + (next ? 1 : -1)) }));
    try {
      const result = next ? await communityService.appreciate(artworkId) : await communityService.withdrawAppreciation(artworkId);
      setState({ appreciated: result.appreciated, count: result.count });
      rememberAppreciation(queryClient, result);
    } catch (error) {
      setState((current) => ({ appreciated: !next, count: Math.max(0, current.count + (next ? -1 : 1)) }));
      toast.error(errorMessage(error));
    } finally {
      busy.current = false;
    }
  }, [artworkId, queryClient, state.appreciated]);

  return { ...state, toggle };
}

function Sparks() {
  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden="true">
      {Array.from({ length: 7 }, (_, index) => {
        const angle = (index / 7) * Math.PI * 2 - Math.PI / 2;
        return (
          <motion.span
            key={index}
            className="absolute left-1/2 top-1/2 -ml-[2px] -mt-[2px] size-1 rounded-full bg-bronze"
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(angle) * 15, y: Math.sin(angle) * 15, opacity: 0, scale: 0.3 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          />
        );
      })}
    </span>
  );
}

export function AppreciateButton({
  artworkId,
  appreciated,
  count,
  compact = false,
  className,
}: {
  artworkId: string;
  appreciated: boolean;
  count: number;
  /** Icon and count only - for tight spots like map previews. */
  compact?: boolean;
  className?: string;
}) {
  const state = useAppreciation(artworkId, { appreciated, count });
  const [burst, setBurst] = React.useState(0);

  return (
    <button
      type="button"
      onClick={() => {
        if (!state.appreciated) setBurst((value) => value + 1);
        void state.toggle();
      }}
      aria-pressed={state.appreciated}
      aria-label={`${state.appreciated ? 'Withdraw your appreciation' : 'Appreciate this photograph'} - ${state.count} appreciations`}
      className={cn(
        'group inline-flex items-center gap-2 rounded-full border text-[0.8125rem] font-medium transition-all duration-200',
        compact ? 'h-9 px-3' : 'h-10 px-4',
        state.appreciated
          ? 'border-bronze/30 bg-bronze-soft text-bronze-deep'
          : 'border-line bg-surface text-ink-soft hover:border-bronze/40 hover:text-bronze',
        className,
      )}
    >
      <span className="relative inline-flex">
        <motion.span
          key={burst}
          className="inline-flex"
          animate={burst ? { scale: [1, 1.35, 0.95, 1], rotate: [0, -8, 4, 0] } : undefined}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          <AppreciateMark filled={state.appreciated} className="size-[1.15rem]" />
        </motion.span>
        <AnimatePresence>{burst > 0 && <Sparks key={burst} />}</AnimatePresence>
      </span>
      {!compact && <span>{state.appreciated ? 'Appreciated' : 'Appreciate'}</span>}
      <span className={cn('tabular-nums', state.appreciated ? 'text-bronze-deep/80' : 'text-muted')}>{formatCount(state.count)}</span>
    </button>
  );
}

/** APPRECIATE for a page that has the photograph but not its count - the gallery's own detail page. */
export function AppreciateForArtwork({ artworkId, compact = false }: { artworkId: string; compact?: boolean }) {
  const { data } = useQuery({
    queryKey: ['community', 'appreciation', artworkId],
    queryFn: () => communityService.appreciationState(artworkId),
    staleTime: 30_000,
  });
  if (!data) return <span className={cn('inline-block animate-pulse rounded-full bg-sand-soft', compact ? 'h-9 w-16' : 'h-10 w-36')} aria-hidden="true" />;
  return <AppreciateButton artworkId={artworkId} appreciated={data.appreciated} count={data.count} compact={compact} />;
}

// ── Save, share, follow ─────────────────────────────────────────────────────

export function SaveButton({ artworkId, saved: initial }: { artworkId: string; saved: boolean }) {
  const { isAuthenticated } = useAuth();
  const prompt = useSignInPrompt();
  const [saved, setSaved] = React.useState(initial);
  React.useEffect(() => setSaved(initial), [initial]);
  const mutation = useMutation({
    mutationFn: () => communityService.toggleSave(artworkId),
    onMutate: () => setSaved((value) => !value),
    onSuccess: (result) => {
      setSaved(result.wishlisted);
      toast.success(result.wishlisted ? 'Saved to your collection' : 'Removed from your collection');
    },
    onError: (error) => {
      setSaved((value) => !value);
      toast.error(errorMessage(error));
    },
  });
  return (
    <button
      type="button"
      onClick={() => (isAuthenticated ? mutation.mutate() : prompt('Sign in to save photographs to your collection.'))}
      aria-pressed={saved}
      aria-label={saved ? 'Remove from your collection' : 'Save to your collection'}
      className={cn('inline-flex size-10 items-center justify-center rounded-full transition-colors hover:bg-sand-soft', saved ? 'text-bronze' : 'text-ink-soft')}
    >
      <Bookmark className="size-[1.15rem]" fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}

export function ShareButton({ title, path }: { title: string; path: string }) {
  const share = async () => {
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${title} | ARTINU`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') toast.error('Could not share that link.');
    }
  };
  return (
    <button
      type="button"
      onClick={() => void share()}
      aria-label="Share"
      className="inline-flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-sand-soft"
    >
      <Share2 className="size-[1.1rem]" />
    </button>
  );
}

export function FollowButton({
  artistId,
  following: initial,
  size = 'md',
  onChange,
}: {
  artistId: string;
  following: boolean;
  size?: 'sm' | 'md';
  onChange?: (following: boolean, followers: number) => void;
}) {
  const { isAuthenticated, user } = useAuth();
  const prompt = useSignInPrompt();
  const queryClient = useQueryClient();
  const [following, setFollowing] = React.useState(initial);
  React.useEffect(() => setFollowing(initial), [initial]);
  const mutation = useMutation({
    mutationFn: () => communityService.toggleFollow(artistId),
    onMutate: () => setFollowing((value) => !value),
    onSuccess: (result) => {
      setFollowing(result.following);
      onChange?.(result.following, result.followers);
      void queryClient.invalidateQueries({ queryKey: ['community', 'feed', 'following'] });
    },
    onError: (error) => {
      setFollowing((value) => !value);
      toast.error(errorMessage(error));
    },
  });
  if (user?.id === artistId) return null;
  return (
    <button
      type="button"
      onClick={() => (isAuthenticated ? mutation.mutate() : prompt('Sign in to follow photographers.'))}
      aria-pressed={following}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-full font-medium transition-colors',
        size === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-[0.8125rem]',
        following ? 'border border-line-strong bg-transparent text-ink hover:bg-sand-soft' : 'bg-ink text-canvas hover:bg-ink-soft',
      )}
    >
      {following ? <UserCheck className="size-3.5" /> : <UserPlus className="size-3.5" />}
      {following ? 'Following' : 'Follow'}
    </button>
  );
}

// ── Comments ────────────────────────────────────────────────────────────────

export function CommentsPanel({ artworkId, onCount }: { artworkId: string; onCount?: (count: number) => void }) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const key = ['community', 'comments', artworkId];
  const { data, isLoading } = useQuery({ queryKey: key, queryFn: () => communityService.comments(artworkId) });
  const [body, setBody] = React.useState('');

  const publish = (comments: CommunityComment[]) => {
    queryClient.setQueryData(key, comments);
    onCount?.(comments.length);
  };
  const add = useMutation({
    mutationFn: () => communityService.addComment(artworkId, body),
    onSuccess: (comment) => {
      setBody('');
      publish([...(data ?? []), comment]);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: (commentId: string) => communityService.deleteComment(commentId),
    onSuccess: (_, commentId) => publish((data ?? []).filter((comment) => comment.id !== commentId)),
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <div className="space-y-3 border-t border-line-soft pt-3">
      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="size-4 animate-spin" /> Loading the conversation…
        </p>
      ) : data && data.length > 0 ? (
        <ul className="space-y-3">
          {data.map((comment) => (
            <li key={comment.id} className="flex gap-2.5">
              <Avatar name={comment.author.name} src={comment.author.avatarUrl} className="mt-0.5 size-7 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[0.8125rem] leading-snug">
                  {comment.author.slug ? (
                    <Link to={`/artists/${comment.author.slug}`} className="font-medium text-ink hover:text-bronze">
                      {comment.author.name}
                    </Link>
                  ) : (
                    <span className="font-medium text-ink">{comment.author.name}</span>
                  )}{' '}
                  <span className="whitespace-pre-line break-words text-ink-soft">{comment.body}</span>
                </p>
                <p className="mt-0.5 flex items-center gap-2 text-[0.7rem] text-subtle">
                  {formatRelative(comment.createdAt)}
                  {comment.mine && (
                    <button
                      type="button"
                      onClick={() => remove.mutate(comment.id)}
                      className="inline-flex items-center gap-1 hover:text-danger"
                      aria-label="Delete your comment"
                    >
                      <Trash2 className="size-3" /> Delete
                    </button>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No comments yet. Say what this photograph made you notice.</p>
      )}

      {isAuthenticated ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (body.trim()) add.mutate();
          }}
        >
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value.slice(0, 1000))}
            rows={1}
            placeholder="Add a thoughtful comment…"
            aria-label="Write a comment"
            className="min-h-10 flex-1 resize-none rounded-xl border border-line bg-canvas-soft px-3.5 py-2.5 text-sm text-ink placeholder:text-subtle focus:border-bronze/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!body.trim() || add.isPending}
            aria-label="Post comment"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-canvas transition-opacity disabled:opacity-40"
          >
            {add.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </button>
        </form>
      ) : (
        <p className="text-sm text-muted">
          <Link to={`/signin?next=/community/p/${artworkId}`} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-bronze">
            Sign in
          </Link>{' '}
          to join the conversation.
        </p>
      )}
    </div>
  );
}
