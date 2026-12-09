import { Bell, ChevronLeft, LogOut, Menu, Settings, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import * as React from 'react';
import { Link, matchRoutes, Outlet, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/dialog';
import { Avatar } from '@/components/ui/display';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/menu';
import { useAuth } from '@/contexts/AuthContext';
import { useUnreadNotifications } from '@/hooks/useNotifications';
import { cn } from '@/lib/utils';
import { router } from '@/routes/router';

export interface DashboardNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /**
   * The routes that select this row, in React Router's path syntax. Without
   * it the row owns `to` and, unless `end` is set, everything below it.
   */
  match?: string[];
  /** Renders a count chip on the right of the row. */
  badgeKey?: 'notifications';
}

export interface DashboardNavGroup {
  title?: string;
  items: DashboardNavItem[];
}

/**
 * Which row the current address belongs to - at most one.
 *
 * Every row's patterns go to React Router's own matcher as one flat route
 * list, so the most specific route wins the way it does in the router itself:
 * `/console/users/employees` is Employees, not People & access, and
 * `/console/content/manager` is Homepage, not Curated lists. Asking each link
 * "is my address a prefix of this one?" - what NavLink does - lit both rows of
 * every such pair, and two rows with the same address lit together.
 */
function useActiveRow(items: DashboardNavItem[], pathname: string): DashboardNavItem | null {
  return React.useMemo(() => {
    const routes = items.flatMap((item, index) =>
      (item.match ?? [item.end ? item.to : `${item.to.replace(/\/$/, '')}/*`]).map((path) => ({
        path,
        id: String(index),
      })),
    );
    const best = matchRoutes(routes, pathname)?.[0];
    return best ? (items[Number(best.route.id)] ?? null) : null;
  }, [items, pathname]);
}

/**
 * The address the router is on, read the moment it changes.
 *
 * React Router renders every navigation as a React transition, and each screen
 * is a lazily loaded component (router.tsx). When the next screen's code is
 * not in the browser yet, React keeps the whole previous render on screen
 * until it arrives - and `useLocation()` with it. A sidebar driven by
 * `useLocation()` therefore kept the old row selected for as long as the
 * download took (995 ms for Expenses, measured), which looked like the click
 * had not registered.
 *
 * The router itself has moved on by then; only React's copy is waiting. Read
 * through useSyncExternalStore, whose updates are never deferred, the sidebar
 * follows every navigation - a click, a link in a page, Back, Forward - in the
 * same frame, while the screen still swaps only once it is ready.
 */
const subscribeToRouter = (notify: () => void) => router.subscribe(() => notify());
const routerPathname = () => router.state.location.pathname;

function useRouterPathname(): string {
  return React.useSyncExternalStore(subscribeToRouter, routerPathname);
}

/**
 * A hairline across the top of the screen while the next one's code is still
 * downloading - the only time the screen lags the sidebar. Held back briefly
 * so that a quick navigation does not flash it.
 */
function ScreenLoading({ loading }: { loading: boolean }) {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    if (!loading) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), 120);
    return () => clearTimeout(timer);
  }, [loading]);

  if (!visible) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-40 h-0.5 animate-pulse bg-bronze" role="status">
      <span className="sr-only">Loading</span>
    </div>
  );
}

/**
 * Two shapes, chosen by what the area is for.
 *
 * `rail` — icons only. Right for Space and Studio, where the nav is short, the
 * screens are photographic, and the sidebar should get out of the way.
 *
 * `sidebar` — labelled and grouped. Right for the Console, which is a working
 * tool: a CEO sees sixteen destinations across six departments, and sixteen
 * unlabelled icons in one column is not navigation, it is a memory test.
 */
export type ShellVariant = 'rail' | 'sidebar';

/**
 * One shell for all three authenticated areas.
 *
 * The rail is icons only, because the labels were carrying no weight the icons
 * and the page title did not already carry — and a 16rem sidebar of text was
 * competing with the photography for the eye. The wordmark stacks over the area
 * name, the current section is a filled bronze chip, and the account controls
 * float over the content rather than sitting in a full-width bar, so a hero
 * photograph can run all the way to the top edge.
 */
export function DashboardShell({
  area,
  basePath,
  groups,
  variant = 'rail',
  footer,
}: {
  area: string;
  basePath: string;
  groups: DashboardNavGroup[];
  variant?: ShellVariant;
  /**
   * Rendered below the routed content. Opt-in rather than always-on: a space
   * owner wants a phone number at the bottom of their order, while a staff
   * console screen does not need one under an audit table.
   */
  footer?: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const shown = useLocation().pathname;
  const pathname = useRouterPathname();

  React.useEffect(() => setOpen(false), [pathname]);

  const items = React.useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const active = useActiveRow(items, pathname);
  const loading = pathname !== shown;

  if (variant === 'sidebar') {
    return (
      <div className="flex min-h-dvh bg-canvas">
        <aside className="sticky top-[var(--app-banner,0px)] hidden h-[calc(100dvh_-_var(--app-banner,0px))] w-60 shrink-0 flex-col border-r border-line bg-canvas-soft lg:flex">
          <Link to={basePath} className="flex items-baseline gap-2.5 px-6 py-7 leading-none">
            <span className="font-display text-xl tracking-[-0.02em] text-ink">ARTINU</span>
            <span className="font-label text-[0.5625rem] uppercase tracking-[0.2em] text-subtle">
              {area}
            </span>
          </Link>

          <div className="flex-1 overflow-y-auto px-3 pb-6">
            <SidebarNav groups={groups} active={active} />
          </div>

          <Link
            to="/"
            className="flex items-center gap-2 border-t border-line px-6 py-4 text-[0.8125rem] text-muted transition-colors hover:text-ink"
          >
            <ChevronLeft className="size-4" />
            Back to the site
          </Link>
        </aside>

        <div className="relative flex min-w-0 flex-1 flex-col">
          <ScreenLoading loading={loading} />
          <div className="absolute right-4 top-4 z-30 flex items-center gap-2 rounded-full bg-canvas/85 py-1.5 pl-3.5 pr-1.5 shadow-subtle backdrop-blur-md sm:right-6 sm:top-5">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Open navigation"
                >
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 bg-canvas p-0">
                <div className="flex h-16 items-center gap-2.5 px-6">
                  <span className="font-display text-xl tracking-[-0.02em] text-ink">ARTINU</span>
                  <span className="font-label text-[0.5625rem] uppercase tracking-[0.2em] text-subtle">
                    {area}
                  </span>
                </div>
                <DrawerNav groups={groups} active={active} />
              </SheetContent>
            </Sheet>

            <NotificationBell basePath={basePath} />
            <AccountMenu basePath={basePath} />
          </div>

          <main className="dash-panel flex-1">
            <Outlet />
          </main>

          {footer}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-canvas">
      {/* ── Icon rail ────────────────────────────────────────────────────── */}
      <aside className="sticky top-[var(--app-banner,0px)] hidden h-[calc(100dvh_-_var(--app-banner,0px))] w-20 shrink-0 flex-col items-center border-r border-line-soft bg-canvas py-6 lg:flex">
        <Link
          to={basePath}
          className="flex flex-col items-center gap-1 leading-none transition-opacity hover:opacity-60"
        >
          <span className="font-display text-base tracking-[-0.02em] text-ink">ARTINU</span>
          <span className="font-label text-[0.4375rem] uppercase tracking-[0.2em] text-subtle">
            {area}
          </span>
        </Link>

        {/* Scrolls, quietly, when the column is shorter than its icons - the Studio has fifteen. */}
        <nav className="no-scrollbar mt-10 flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-y-auto py-0.5" aria-label="Dashboard">
          {items.map((item) => (
            <RailLink key={item.to} item={item} active={item === active} />
          ))}
        </nav>

        <Link
          to="/"
          aria-label="Back to the ARTINU site"
          title="Back to the site"
          className="font-display text-lg text-bronze transition-opacity hover:opacity-60"
        >
          A
        </Link>
      </aside>

      <div className="relative flex min-w-0 flex-1 flex-col">
        <ScreenLoading loading={loading} />
        {/* ── Floating account controls ──────────────────────────────────── */}
        <div className="absolute right-4 top-4 z-30 flex items-center gap-2 rounded-full bg-canvas/85 py-1.5 pl-3.5 pr-1.5 shadow-subtle backdrop-blur-md sm:right-6 sm:top-5">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="bg-canvas/80 backdrop-blur-sm lg:hidden"
                aria-label="Open navigation"
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-canvas p-0">
              <div className="flex h-16 items-center gap-2.5 px-6">
                <span className="font-display text-xl tracking-[-0.02em] text-ink">ARTINU</span>
                <span className="font-label text-[0.5625rem] uppercase tracking-[0.2em] text-subtle">
                  {area}
                </span>
              </div>
              <DrawerNav groups={groups} active={active} />
            </SheetContent>
          </Sheet>

          <NotificationBell basePath={basePath} />
          <AccountMenu basePath={basePath} />
        </div>

        <main className="dash-panel flex-1">
          <Outlet />
        </main>

        {footer}
      </div>
    </div>
  );
}

/** Labelled, grouped navigation — the Console's shape. */
function SidebarNav({ groups, active }: { groups: DashboardNavGroup[]; active: DashboardNavItem | null }) {
  const { count } = useUnreadNotifications();
  const navRef = React.useRef<HTMLElement>(null);

  // A deep link to a row near the bottom (Your account) opens with that row
  // scrolled into the column, not hidden below it. Only the column moves.
  React.useLayoutEffect(() => {
    const row = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    const column = navRef.current?.parentElement;
    if (!row || !column) return;
    const rowBox = row.getBoundingClientRect();
    const columnBox = column.getBoundingClientRect();
    if (rowBox.top < columnBox.top) column.scrollTop -= columnBox.top - rowBox.top + 8;
    else if (rowBox.bottom > columnBox.bottom) column.scrollTop += rowBox.bottom - columnBox.bottom + 8;
  }, [active]);

  return (
    <nav ref={navRef} className="flex flex-col gap-7" aria-label="Console">
      {groups.map((group, index) => (
        <div key={group.title ?? index}>
          {group.title && (
            <p className="px-3 pb-2.5 font-label text-[0.5625rem] uppercase tracking-[0.18em] text-subtle">
              {group.title}
            </p>
          )}
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const isActive = item === active;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'group flex items-center gap-3 rounded-md px-3 py-2 text-[0.8125rem] transition-colors',
                    isActive ? 'bg-ink font-medium text-canvas' : 'text-muted hover:bg-sand hover:text-ink',
                  )}
                >
                  {/*
                    The icon inherits currentColor when the row is filled.
                    It used to stay bronze while the label went ink, so an
                    active row carried two accent colours at once.
                  */}
                  <item.icon
                    className={cn(
                      'size-4 shrink-0',
                      isActive ? 'stroke-[2]' : 'stroke-[1.5] text-muted group-hover:text-ink',
                    )}
                  />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badgeKey === 'notifications' && count > 0 && (
                    <span className="flex min-w-5 items-center justify-center rounded-full bg-bronze px-1.5 font-label tabular-nums text-[0.5625rem] text-white">
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/** One icon in the rail. The label survives as the accessible name and tooltip. */
function RailLink({ item, active: isActive }: { item: DashboardNavItem; active: boolean }) {
  const { count } = useUnreadNotifications();
  const badge = item.badgeKey === 'notifications' ? count : 0;

  return (
    <Link
      to={item.to}
      title={item.label}
      aria-label={item.label}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'relative flex size-10 items-center justify-center rounded-[0.625rem] transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bronze/40',
        /*
          THE DULL ICONS.

          Measured against the tokens: the inactive icon was `text-subtle`,
          #928a80 on the #f7f5f2 canvas, which is 3.13:1 - the bare floor for a
          graphical object, and the state ten of the eleven rail icons are in
          at any moment. That is what "these icons are really dull" was.

          The selected one was barely better as a signal: bronze on
          bronze-soft is a pale wash rather than a selection.

          Now it is a filled chip with a white glyph - 6.67:1, and the "plain
          white" the founder asked for - and the resting state moves up to
          `text-muted` (#6b645c), 5.36:1. A heavier stroke on the active icon
          because at 18px a 1.5 stroke disappears against a filled ground.
        */
        isActive ? 'bg-bronze text-white shadow-subtle' : 'text-muted hover:bg-sand-soft hover:text-ink',
      )}
    >
      <item.icon className={cn('size-[1.125rem]', isActive ? 'stroke-[2]' : 'stroke-[1.5]')} />
      {badge > 0 && (
        <span
          /* On a filled chip the bronze dot disappears into the ground, so
             it flips to the paper colour when the item is selected. */
          className={cn(
            'absolute right-1.5 top-1.5 size-1.5 rounded-full',
            isActive ? 'bg-canvas' : 'bg-bronze',
          )}
          aria-hidden
        />
      )}
    </Link>
  );
}

/** Mobile drawer keeps the labels — there is room for them there. */
function DrawerNav({ groups, active }: { groups: DashboardNavGroup[]; active: DashboardNavItem | null }) {
  const { count } = useUnreadNotifications();

  return (
    <nav className="flex flex-col gap-6 overflow-y-auto px-3 pb-8" aria-label="Dashboard">
      {groups.map((group, index) => (
        <div key={group.title ?? index} className="flex flex-col gap-0.5">
          {group.title && (
            <p className="px-3 pb-2 font-label text-[0.5625rem] uppercase tracking-[0.18em] text-subtle">
              {group.title}
            </p>
          )}
          {group.items.map((item) => {
            const isActive = item === active;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'group flex items-center gap-3 rounded-md px-3 py-2 text-[0.8125rem] transition-colors',
                  isActive ? 'bg-ink font-medium text-canvas' : 'text-muted hover:bg-sand-soft hover:text-ink',
                )}
              >
                <item.icon
                  className={cn(
                    'size-[1.0625rem] shrink-0',
                    isActive ? 'stroke-[2]' : 'stroke-[1.5] text-muted group-hover:text-ink',
                  )}
                />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badgeKey === 'notifications' && count > 0 && (
                  <span className="flex min-w-5 items-center justify-center rounded-full bg-bronze px-1.5 font-label tabular-nums text-[0.5625rem] text-white">
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}

      <Link
        to="/"
        className="flex items-center gap-2 rounded-md px-3 py-2 text-[0.8125rem] text-muted transition-colors hover:bg-sand-soft hover:text-ink"
      >
        <ChevronLeft className="size-4" />
        Back to site
      </Link>
    </nav>
  );
}

function NotificationBell({ basePath }: { basePath: string }) {
  const { count } = useUnreadNotifications();

  return (
    <Link
      to={`${basePath}/notifications`}
      aria-label={`Notifications, ${count} unread`}
      className="flex items-center gap-2 rounded-full text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bronze/40"
    >
      <Bell className="size-[1.125rem] stroke-[1.5]" />
      {count > 0 && (
        <span className="flex size-6 items-center justify-center rounded-full bg-bronze-soft font-label tabular-nums text-[0.625rem] text-bronze-deep">
          {count > 99 ? '99' : count}
        </span>
      )}
    </Link>
  );
}

function AccountMenu({ basePath }: { basePath: string }) {
  const { user, profile, signOut } = useAuth();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="ml-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bronze/40"
          aria-label="Account menu"
        >
          <Avatar
            name={profile?.fullName ?? user?.email}
            src={profile?.avatarUrl}
            className="size-8 ring-1 ring-line"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate">{profile?.fullName ?? 'Your account'}</span>
          <span className="truncate text-xs font-normal text-subtle">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to={`${basePath}/profile`}>
            <User /> Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={`${basePath}/profile`}>
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The head of a dashboard screen: title in the display serif, one line of plain
 * explanation, a short bronze rule, and the actions that belong to the screen.
 */
export function PanelHeader({
  title,
  description,
  actions,
  eyebrow,
  icon: Icon,
  rule = true,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  icon?: LucideIcon;
  /** The bronze underline. Off for screens that open straight into a table. */
  rule?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mb-9 flex flex-wrap items-start justify-between gap-x-6 gap-y-4',
        // The account pill floats over this corner, so screen actions have to
        // sit clear of it rather than underneath.
        actions && 'sm:pr-[9.5rem]',
        className,
      )}
    >
      <div className="w-full min-w-0 sm:w-auto">
        {/*
          Phones. Reserving the pill's 9.5rem down the whole header left a
          320px screen about 130px for the title, its description and every
          action, so titles overran their box and action rows ran off the
          screen. Below sm the pill only needs its corner: a float of its size
          (the Studio's pill, 162px, is the widest) takes that corner. A short
          eyebrow can sit beside it; the title clears it - a flex heading is
          squeezed beside a float even when a word cannot fit there - and the
          title, description and actions get the full width underneath.
        */}
        <span aria-hidden className="float-right ml-3 h-[3.25rem] w-[9.75rem] sm:hidden" />
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        {/* overflow-wrap:anywhere - a title that is one long word (a person's
            name in People & access) breaks instead of running off a phone. */}
        <h1 className="flex items-center gap-2.5 font-display text-[2rem] leading-none text-ink [overflow-wrap:anywhere] max-sm:clear-right sm:text-[2.25rem]">
          {Icon && <Icon className="size-5 shrink-0 stroke-[1.4] text-bronze" aria-hidden />}
          {title}
        </h1>
        {description && <p className="mt-2.5 max-w-2xl text-sm text-muted">{description}</p>}
        {rule && <span className="rule mt-5" />}
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-3 sm:shrink-0">{actions}</div>}
    </div>
  );
}

/** Kept for the console, which is a working tool and wants a plainer head. */
export const PageHeader = PanelHeader;

/**
 * A labelled sub-section: mono label, hairline, content, optional right link.
 * Used inside a screen, under the {@link PanelHeader}.
 */
export function Block({
  label,
  hint,
  aside,
  children,
  className,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2.5">
        <h2 className="eyebrow eyebrow-muted">{label}</h2>
        {hint && <p className="text-xs text-subtle">{hint}</p>}
        {aside}
      </div>
      <div className="pt-5">{children}</div>
    </section>
  );
}
