import { NavLink, Outlet, useMatch } from 'react-router-dom';
import { CommunitySidebar } from '@/features/community/CommunityLayout';
import { CommunityBaseContext } from '@/features/community/base';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { to: '/studio/community', label: 'Feed', end: true },
  { to: '/studio/community/discover', label: 'Discover photographers' },
  { to: '/studio/community/explore', label: 'Explore map' },
  { to: '/studio/community/spaces', label: 'ARTINU in Spaces' },
  { to: '/studio/community/themes', label: 'Weekly themes' },
  { to: '/studio/community/saved', label: 'Collections' },
  { to: '/studio/community/activity', label: 'My activity' },
];

/**
 * The community inside a photographer's Studio: the same pages as the public
 * /community, framed by the Studio's own navigation rather than the
 * community's three-column shell - a strip of sections above, the page in the
 * middle at the feed's reading width, and the community sidebar beside it on a
 * wide screen. The map takes the full width.
 */
export default function StudioCommunityLayout() {
  const wide = Boolean(useMatch('/studio/community/explore'));

  return (
    <CommunityBaseContext.Provider value="/studio/community">
      {/*
        Clear of the Studio's floating account controls at the top right. They
        end 68px down and reach ~10rem in from the edge. Padding (pr-40) only
        kept them clear while the row fit: once it scrolls - every width up to
        1024px - the padding sits at the END of the scroll and the visible
        links ran under the controls. So: below sm the row starts beneath them
        and keeps the full width; from sm up its box stops 10rem short of them.
      */}
      <nav aria-label="Community" className="no-scrollbar -mx-1 mb-6 flex gap-1 overflow-x-auto px-1 pb-1 max-sm:mt-12 sm:mr-40">
        {SECTIONS.map((section) => (
          <NavLink
            key={section.to}
            to={section.to}
            end={section.end}
            className={({ isActive }) =>
              cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-[0.8125rem] transition-colors',
                isActive ? 'bg-ink text-canvas' : 'text-muted hover:bg-sand-soft hover:text-ink',
              )
            }
          >
            {section.label}
          </NavLink>
        ))}
      </nav>

      <div className={cn('grid gap-8', !wide && 'xl:grid-cols-[minmax(0,1fr)_20rem]')}>
        <div className={cn('min-w-0', !wide && 'mx-auto w-full max-w-[680px]')}>
          <Outlet />
        </div>
        {!wide && (
          <aside className="hidden xl:block">
            <div className="sticky top-6">
              <CommunitySidebar />
            </div>
          </aside>
        )}
      </div>
    </CommunityBaseContext.Provider>
  );
}
