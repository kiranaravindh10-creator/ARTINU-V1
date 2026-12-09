import { GALLERY_CATEGORY_LABELS, formatRelative, type CommunityPhotographer, type CommunityPost } from '@artinu/shared';
import { motion } from 'framer-motion';
import { Eye, MapPin, MessageCircle, Sparkles } from 'lucide-react';
import * as React from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { cn } from '@/lib/utils';
import { useCommunityPath } from '@/features/community/base';
import {
  AppreciateButton,
  CommentsPanel,
  FollowButton,
  SaveButton,
  ShareButton,
  formatCount,
} from '@/features/community/components/engagement';

/** Between 4:5 portrait and a wide 1.9:1. Outside it the whole photograph is fitted, never cropped. */
function frameRatio(width: number, height: number) {
  const natural = width > 0 && height > 0 ? width / height : 0.8;
  const ratio = Math.min(1.9, Math.max(0.8, natural));
  return { ratio, fitted: Math.abs(ratio - natural) > 0.01 };
}

export function PostCard({ post, priority = false, openComments = false }: { post: CommunityPost; priority?: boolean; openComments?: boolean }) {
  const [showComments, setShowComments] = React.useState(openComments);
  const [comments, setComments] = React.useState(post.comments);
  const { ratio, fitted } = frameRatio(post.width, post.height);
  const to = useCommunityPath();

  React.useEffect(() => setComments(post.comments), [post.comments]);
  React.useEffect(() => {
    const onLive = (event: Event) => {
      const detail = (event as CustomEvent<{ artworkId: string; count: number }>).detail;
      if (detail?.artworkId === post.id) setComments(detail.count);
    };
    window.addEventListener('artinu:community-comment', onLive);
    return () => window.removeEventListener('artinu:community-comment', onLive);
  }, [post.id]);

  const place = post.location || post.artist.city;
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden rounded-2xl border border-line-soft bg-surface shadow-card"
    >
      <header className="flex items-center gap-3 px-4 py-3">
        <Link to={`/artists/${post.artist.slug}`} className="shrink-0" aria-label={`${post.artist.name}'s profile`}>
          <Avatar name={post.artist.name} src={post.artist.avatarUrl} className="size-10" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/artists/${post.artist.slug}`} className="flex items-center gap-1.5 truncate font-medium text-ink transition-colors hover:text-bronze">
            <span className="truncate">{post.artist.name}</span>
            {post.artist.featured && <Sparkles className="size-3.5 shrink-0 text-bronze" aria-label="Featured photographer" />}
          </Link>
          {place && (
            <p className="flex items-center gap-1 truncate text-xs text-muted">
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">{place}</span>
              {typeof post.distanceKm === 'number' && <span className="shrink-0 text-subtle">· {post.distanceKm} km away</span>}
            </p>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-sand-soft px-2.5 py-1 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-ink-soft">
          {GALLERY_CATEGORY_LABELS[post.category]}
        </span>
      </header>

      <Link
        to={to(`/p/${post.id}`)}
        className="group relative block overflow-hidden"
        style={{ aspectRatio: String(ratio), backgroundColor: `${post.dominantColor}22` }}
        aria-label={`Open “${post.title}”`}
      >
        <Photo
          src={post.imageUrl}
          variants={post.imageVariants}
          alt={post.title}
          priority={priority}
          sizes="(min-width: 1024px) 640px, 100vw"
          className="size-full transition-transform duration-700 ease-out group-hover:scale-[1.015]"
          imgClassName={fitted ? 'object-contain' : 'object-cover'}
        />
      </Link>

      <div className="space-y-3 px-4 pb-4 pt-3">
        <div className="flex items-center gap-1.5">
          <AppreciateButton artworkId={post.id} appreciated={post.appreciated} count={post.appreciations} />
          <button
            type="button"
            onClick={() => setShowComments((value) => !value)}
            aria-expanded={showComments}
            className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] text-ink-soft transition-colors hover:bg-sand-soft"
          >
            <MessageCircle className="size-[1.1rem]" />
            <span className="tabular-nums">{formatCount(comments)}</span>
            <span className="sr-only">comments</span>
          </button>
          <div className="ml-auto flex items-center">
            <SaveButton artworkId={post.id} saved={post.saved} />
            <ShareButton title={post.title} path={`/community/p/${post.id}`} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Link to={to(`/p/${post.id}`)} className="block font-display text-lg leading-snug text-ink hover:text-bronze">
            {post.title}
          </Link>
          {post.caption && <p className="line-clamp-3 text-sm leading-relaxed text-ink-soft">{post.caption}</p>}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
            <span className="inline-flex items-center gap-1">
              <Eye className="size-3.5" /> {formatCount(post.views)} views
            </span>
            <span>{formatRelative(post.createdAt)}</span>
            {post.photoId && <span className="font-mono">{post.photoId}</span>}
          </p>
          {post.displayedAt && post.displayedAt.length > 0 && (
            <p className="text-xs text-muted">
              On display at{' '}
              {post.displayedAt.map((space, index) => (
                <React.Fragment key={space.slug}>
                  {index > 0 && ', '}
                  <Link to={`/in-spaces/${space.slug}`} className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:text-bronze">
                    {space.name}
                  </Link>
                </React.Fragment>
              ))}
            </p>
          )}
        </div>

        {showComments && <CommentsPanel artworkId={post.id} onCount={setComments} />}
      </div>
    </motion.article>
  );
}

export function PostCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line-soft bg-surface">
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="size-10 animate-pulse rounded-full bg-sand" />
        <div className="h-3 w-32 animate-pulse rounded bg-sand" />
      </div>
      <div className="aspect-[4/5] animate-pulse bg-sand-soft" />
      <div className="space-y-2 p-4">
        <div className="h-4 w-1/2 animate-pulse rounded bg-sand" />
        <div className="h-3 w-3/4 animate-pulse rounded bg-sand-soft" />
      </div>
    </div>
  );
}

/** A photographer, as Discover and the sidebar show them. */
export function PhotographerCard({ photographer, className }: { photographer: CommunityPhotographer; className?: string }) {
  const [followers, setFollowers] = React.useState(photographer.followers);
  return (
    <article className={cn('group overflow-hidden rounded-2xl border border-line-soft bg-surface shadow-subtle transition-shadow hover:shadow-card', className)}>
      <Link to={`/artists/${photographer.slug}`} className="grid grid-cols-3 gap-0.5 bg-line-soft" aria-label={`${photographer.name}'s portfolio`}>
        {photographer.previews.slice(0, 3).map((preview) => (
          <div key={preview.id} className={cn('relative aspect-square overflow-hidden', photographer.previews.length === 1 && 'col-span-3 aspect-[3/1]')} style={{ backgroundColor: preview.dominantColor }}>
            <Photo src={preview.thumbnailUrl} variants={preview.imageVariants} alt={preview.title} thumbnail className="size-full transition-transform duration-500 group-hover:scale-105" />
          </div>
        ))}
        {photographer.previews.length === 2 && <div className="aspect-square bg-sand-soft" />}
      </Link>
      <div className="flex items-start gap-3 p-4">
        <Avatar name={photographer.name} src={photographer.avatarUrl} className="-mt-9 size-12 shrink-0 border-2 border-surface" />
        <div className="min-w-0 flex-1">
          <Link to={`/artists/${photographer.slug}`} className="flex items-center gap-1.5 font-medium text-ink hover:text-bronze">
            <span className="truncate">{photographer.name}</span>
            {photographer.featured && <Sparkles className="size-3.5 shrink-0 text-bronze" aria-label="Featured photographer" />}
          </Link>
          <p className="truncate text-xs text-muted">
            {[photographer.specialisation ? GALLERY_CATEGORY_LABELS[photographer.specialisation] : null, photographer.city].filter(Boolean).join(' · ')}
          </p>
        </div>
        <FollowButton artistId={photographer.id} following={photographer.following} size="sm" onChange={(_, count) => setFollowers(count)} />
      </div>
      <dl className="grid grid-cols-3 border-t border-line-soft text-center">
        {[
          ['Photographs', photographer.photoCount],
          ['Followers', followers],
          ['Appreciations', photographer.appreciations],
        ].map(([label, value]) => (
          <div key={label as string} className="px-1 py-2.5">
            <dt className="text-[0.5625rem] uppercase tracking-[0.06em] text-subtle">{label}</dt>
            <dd className="font-display text-base text-ink tabular-nums">{formatCount(value as number)}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

/** One line in a sidebar list. */
export function PhotographerRow({ photographer, note }: { photographer: CommunityPhotographer; note?: string }) {
  return (
    <div className="flex items-center gap-3">
      <Link to={`/artists/${photographer.slug}`} className="shrink-0">
        <Avatar name={photographer.name} src={photographer.avatarUrl} className="size-9" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/artists/${photographer.slug}`} className="block truncate text-[0.8125rem] font-medium text-ink hover:text-bronze">
          {photographer.name}
        </Link>
        <p className="truncate text-[0.7rem] text-muted">
          {note ?? [photographer.specialisation ? GALLERY_CATEGORY_LABELS[photographer.specialisation] : null, photographer.city].filter(Boolean).join(' · ')}
        </p>
      </div>
      <FollowButton artistId={photographer.id} following={photographer.following} size="sm" />
    </div>
  );
}
