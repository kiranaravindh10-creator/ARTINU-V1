import { GALLERY_CATEGORY_LABELS, formatRelative } from '@artinu/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Bookmark,
  Compass,
  Frame,
  Home,
  Images,
  Lightbulb,
  Map,
  Megaphone,
  MessageSquare,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { Link, NavLink, Outlet, useMatch } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import { Avatar } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { useCommunityPath } from '@/features/community/base';
import { communityService } from '@/services/community.service';
import { PhotographerRow } from '@/features/community/components/cards';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Home;
  end?: boolean;
  soon?: boolean;
}

function useNavItems(): NavItem[] {
  const { user } = useAuth();
  const settings = user?.role === 'artist' ? '/studio/profile' : user?.role === 'space_owner' ? '/space/profile' : user ? '/console/profile' : null;
  return [
    { to: '/community', label: 'Home', icon: Home, end: true },
    { to: '/community/discover', label: 'Discover Photographers', icon: Users },
    { to: '/community/explore', label: 'Explore Map', icon: Map },
    { to: '/community/spaces', label: 'ARTINU in Spaces', icon: Frame },
    { to: '/community/themes', label: 'Weekly Themes', icon: Lightbulb },
    { to: '/community/messages', label: 'Messages', icon: MessageSquare, soon: true },
    { to: '/community/saved', label: 'Collections', icon: Bookmark },
    ...(user?.role === 'artist' ? [{ to: '/studio/portfolio', label: 'My Portfolio', icon: Images }] : []),
    { to: '/community/activity', label: 'My Activity', icon: Activity },
    ...(settings ? [{ to: settings, label: 'Settings', icon: Settings }] : []),
  ];
}

function ProfileCard() {
  const { user, profile, isAuthenticated } = useAuth();
  if (!isAuthenticated || !user) {
    return (
      <div className="rounded-2xl border border-line-soft bg-surface p-4" data-signed-out-only="">
        <p className="font-display text-lg leading-snug text-ink">Join the ARTINU community</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">Follow photographers, comment, and keep the photographs you love. Appreciating needs no account.</p>
        <div className="mt-3 flex gap-2">
          <Link to="/signin?next=/community" className="inline-flex h-9 flex-1 items-center justify-center rounded-full bg-ink text-[0.8125rem] font-medium text-canvas hover:bg-ink-soft">
            Sign in
          </Link>
          <Link to="/join" className="inline-flex h-9 flex-1 items-center justify-center rounded-full border border-line-strong text-[0.8125rem] font-medium text-ink hover:bg-sand-soft">
            Join
          </Link>
        </div>
      </div>
    );
  }
  const name = (profile?.displayName ?? '').trim() || (profile?.fullName ?? '').trim() || user.email;
  const subtitle = user.role === 'artist' ? profile?.city || 'Photographer' : user.role === 'space_owner' ? 'Art lover' : 'ARTINU team';
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line-soft bg-surface p-3">
      <Avatar name={name} src={profile?.avatarUrl} className="size-11" />
      <div className="min-w-0">
        <p className="truncate font-medium text-ink">{name}</p>
        <p className="truncate text-xs text-muted">{subtitle}</p>
      </div>
    </div>
  );
}

function SideNav() {
  const items = useNavItems();
  return (
    <nav aria-label="Community" className="space-y-0.5">
      {items.map((item) =>
        item.soon ? (
          <span key={item.to} className="flex cursor-default items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-subtle" title="Messages are not available yet">
            <item.icon className="size-[1.15rem]" />
            {item.label}
            <span className="ml-auto rounded-full bg-sand-soft px-2 py-0.5 text-[0.625rem] uppercase tracking-[0.1em]">Soon</span>
          </span>
        ) : (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                isActive ? 'bg-ink text-canvas' : 'text-ink-soft hover:bg-sand-soft hover:text-ink',
              )
            }
          >
            <item.icon className="size-[1.15rem]" />
            {item.label}
          </NavLink>
        ),
      )}
    </nav>
  );
}

/** Phones and tablets: the five places people go most, at the bottom of the screen. */
function BottomNav() {
  const items = useNavItems().filter((item) => ['/community', '/community/discover', '/community/explore', '/community/spaces', '/community/activity'].includes(item.to));
  const short: Record<string, string> = {
    '/community': 'Home',
    '/community/discover': 'Discover',
    '/community/explore': 'Map',
    '/community/spaces': 'Spaces',
    '/community/activity': 'You',
  };
  return (
    <nav aria-label="Community" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => cn('flex flex-col items-center gap-0.5 py-2 text-[0.6875rem]', isActive ? 'text-bronze' : 'text-ink-soft')}
          >
            <item.icon className="size-5" />
            {short[item.to]}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function SidebarSection({ title, icon: Icon, children, action }: { title: string; icon: typeof Home; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line-soft bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-label text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-muted">
          <Icon className="size-3.5" /> {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function CommunitySidebar() {
  const to = useCommunityPath();
  const { data } = useQuery({ queryKey: ['community', 'sidebar'], queryFn: communityService.sidebar, staleTime: 60_000 });
  if (!data) {
    return (
      <div className="space-y-4" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <div key={index} className="h-40 animate-pulse rounded-2xl bg-sand-soft" />
        ))}
      </div>
    );
  }
  const { spotlight } = data;
  return (
    <div className="space-y-4">
      {spotlight && (
        <section className="overflow-hidden rounded-2xl border border-line-soft bg-surface">
          <div className="grid grid-cols-3 gap-0.5 bg-line-soft">
            {spotlight.previews.slice(0, 3).map((preview) => (
              <Link key={preview.id} to={to(`/p/${preview.id}`)} className="aspect-square overflow-hidden" style={{ backgroundColor: preview.dominantColor }}>
                <Photo src={preview.thumbnailUrl} variants={preview.imageVariants} alt={preview.title} thumbnail className="size-full" />
              </Link>
            ))}
          </div>
          <div className="p-4">
            <p className="flex items-center gap-1.5 font-label text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-bronze">
              <Sparkles className="size-3.5" /> Featured photographer
            </p>
            <Link to={`/artists/${spotlight.slug}`} className="mt-2 flex items-center gap-3">
              <Avatar name={spotlight.name} src={spotlight.avatarUrl} className="size-10" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg text-ink">{spotlight.name}</p>
                <p className="truncate text-xs text-muted">
                  {[spotlight.specialisation ? GALLERY_CATEGORY_LABELS[spotlight.specialisation] : null, spotlight.city].filter(Boolean).join(' · ')}
                </p>
              </div>
            </Link>
            {spotlight.introduction && <p className="mt-3 line-clamp-4 text-[0.8125rem] leading-relaxed text-ink-soft">{spotlight.introduction}</p>}
            <Link to={`/artists/${spotlight.slug}`} className="mt-3 inline-flex text-[0.8125rem] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-bronze">
              View portfolio
            </Link>
          </div>
        </section>
      )}

      {data.themes.length > 0 && (
        <SidebarSection title="Photography themes" icon={Lightbulb} action={<Link to={to('/themes')} className="text-xs text-muted hover:text-bronze">All</Link>}>
          <ul className="space-y-2.5">
            {data.themes.map((theme) => (
              <li key={theme.id}>
                <Link to={to(`/themes/${theme.slug}`)} className="block rounded-xl bg-canvas-soft p-3 transition-colors hover:bg-sand-soft">
                  <p className="flex items-center gap-2 text-sm font-medium text-ink">
                    {theme.title}
                    {theme.active && <span className="rounded-full bg-success-soft px-2 py-0.5 text-[0.625rem] uppercase tracking-[0.1em] text-success">Open</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {theme.active ? `${theme.submissions} entries` : theme.startsOn ? `Opens ${theme.startsOn}` : 'Coming soon'}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </SidebarSection>
      )}

      {data.trendingCategories.length > 0 && (
        <SidebarSection title="Trending categories" icon={Compass}>
          <div className="flex flex-wrap gap-2">
            {data.trendingCategories.map((trend) => (
              <Link
                key={trend.category}
                to={to(`?category=${trend.category}`)}
                className="rounded-full border border-line px-3 py-1.5 text-xs text-ink-soft transition-colors hover:border-bronze/40 hover:text-bronze"
              >
                {trend.label}
              </Link>
            ))}
          </div>
        </SidebarSection>
      )}

      {data.featuredPhotographs.length > 0 && (
        <SidebarSection title="Featured photographs" icon={Images}>
          <div className="grid grid-cols-3 gap-1.5">
            {data.featuredPhotographs.map((post) => (
              <Link key={post.id} to={to(`/p/${post.id}`)} className="aspect-square overflow-hidden rounded-lg" style={{ backgroundColor: post.dominantColor }} title={`${post.title} - ${post.artist.name}`}>
                <Photo src={post.thumbnailUrl} variants={post.imageVariants} alt={post.title} thumbnail className="size-full transition-transform duration-500 hover:scale-105" />
              </Link>
            ))}
          </div>
        </SidebarSection>
      )}

      {data.featuredPhotographers.length > 0 && (
        <SidebarSection title="Featured photographers" icon={Sparkles}>
          <div className="space-y-3">{data.featuredPhotographers.map((photographer) => <PhotographerRow key={photographer.id} photographer={photographer} />)}</div>
        </SidebarSection>
      )}

      {data.newArtists.length > 0 && (
        <SidebarSection title="New artists" icon={Users}>
          <div className="space-y-3">
            {data.newArtists.map((photographer) => (
              <PhotographerRow key={photographer.id} photographer={photographer} note={`Joined ${formatRelative(photographer.joinedAt)}`} />
            ))}
          </div>
        </SidebarSection>
      )}

      {data.recommended.length > 0 && (
        <SidebarSection title="Recommended for you" icon={Compass} action={<Link to={to('/discover')} className="text-xs text-muted hover:text-bronze">More</Link>}>
          <div className="space-y-3">{data.recommended.map((photographer) => <PhotographerRow key={photographer.id} photographer={photographer} />)}</div>
        </SidebarSection>
      )}

      {data.announcements.length > 0 && (
        <SidebarSection title="ARTINU announcements" icon={Megaphone}>
          <ul className="space-y-3">
            {data.announcements.map((note) => (
              <li key={note.id}>
                <p className="text-sm font-medium text-ink">{note.title}</p>
                <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-muted">{note.body}</p>
                <p className="mt-1 text-[0.6875rem] text-subtle">{formatRelative(note.sentAt)}</p>
              </li>
            ))}
          </ul>
        </SidebarSection>
      )}
    </div>
  );
}

/**
 * The community shell: navigation on the left, the page in the middle, the
 * community around it on the right. The map takes the middle and right
 * together; phones get a top bar and the five main places at the bottom.
 *
 * Inside the single-page app it renders the matched route through <Outlet />.
 * The pages Next.js renders natively pass themselves in as `children` (see
 * src/app/(community)/community-shell.tsx); the markup around them is the same.
 */
export default function CommunityLayout({ children }: { children?: React.ReactNode }) {
  const wide = Boolean(useMatch('/community/explore'));
  return (
    <div className="min-h-screen bg-canvas pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-line-soft bg-canvas/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo size="small" to="/community" />
        <Link to="/" className="text-xs text-muted hover:text-ink">artinu.in</Link>
      </header>
      <div
        className={cn(
          'mx-auto grid max-w-[1440px] gap-6 px-4 lg:px-6 xl:gap-8',
          wide ? 'lg:grid-cols-[248px_minmax(0,1fr)]' : 'lg:grid-cols-[248px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)_320px]',
        )}
      >
        <aside className="hidden lg:block">
          <div className="sticky top-0 flex h-screen flex-col gap-5 overflow-y-auto py-6">
            <Logo to="/community" />
            <ProfileCard />
            <SideNav />
            <p className="mt-auto px-3 text-[0.6875rem] leading-relaxed text-subtle">
              <Link to="/" className="hover:text-ink">artinu.in</Link> · <Link to="/gallery" className="hover:text-ink">Gallery</Link> ·{' '}
              <Link to="/legal/community-guidelines" className="hover:text-ink">Guidelines</Link>
            </p>
          </div>
        </aside>
        <main className={cn('min-w-0 py-6', !wide && 'mx-auto w-full max-w-[680px]')}>
          {children ?? <Outlet />}
        </main>
        {!wide && (
          <aside className="hidden xl:block">
            <div className="sticky top-0 max-h-screen overflow-y-auto py-6 pr-1">
              <CommunitySidebar />
            </div>
          </aside>
        )}
      </div>
      <BottomNav />
    </div>
  );
}
