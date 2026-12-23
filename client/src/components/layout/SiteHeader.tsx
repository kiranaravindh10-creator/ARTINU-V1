import { Bell, Frame, LayoutGrid, LogOut, User } from 'lucide-react';
import * as React from 'react';
import { Link, useLocation } from '@/lib/router';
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
import { useCart } from '@/contexts/CartContext';
import { WORDMARK_PATHS, WORDMARK_VIEWBOX } from '@/components/layout/wordmark';

/*
  The redesigned site's header, for the pages still built in the app (see
  site-frame.css). Same links, logo and buttons as the header on Home, Spaces,
  Artists, Gallery and About, in its light form. The redesigned pages are
  served whole by route handlers, so links to them are plain anchors.

  A signed-in member keeps what the old header gave them: the account menu
  (dashboard, notifications, profile, sign out) and, for a space owner, the cart.
*/
const LINKS = [
  { href: '/spaces', label: 'Spaces' },
  { href: '/artists', label: 'Artists' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/about', label: 'About' },
];

export function Wordmark() {
  return (
    <svg viewBox={WORDMARK_VIEWBOX} aria-hidden="true" focusable="false">
      {WORDMARK_PATHS.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

export function SiteHeader() {
  const { isAuthenticated, user, profile, homePath, signOut } = useAuth();
  const { count } = useCart();
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The phone menu closes on navigation and on Escape, and holds the page still while open.
  React.useEffect(() => setOpen(false), [pathname]);
  React.useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      root.style.overflow = before;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const talkHere = pathname === '/lets-talk';

  return (
    <div className={open ? 'rdf-open' : undefined}>
      <header className={scrolled ? 'rdf-nav is-scrolled' : 'rdf-nav'}>
        <a className="rdf-logo" href="/" aria-label="ARTINU home">
          <Wordmark />
        </a>
        <nav className="rdf-bar" aria-label="Main">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} aria-current={pathname === l.href ? 'page' : undefined}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="rdf-r">
          {isAuthenticated && user?.role === 'space_owner' && (
            <Link className="rdf-icon" to="/space/cart" aria-label={`Cart, ${count} items`}>
              <Frame aria-hidden="true" />
              {count > 0 && <b>{count > 9 ? '9+' : count}</b>}
            </Link>
          )}
          {isAuthenticated ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rdf-acct" type="button" aria-label="Account menu">
                  <Avatar name={profile?.fullName ?? user?.email} src={profile?.avatarUrl} className="size-9" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="flex flex-col gap-0.5">
                  <span className="truncate">{profile?.fullName ?? 'Your account'}</span>
                  <span className="truncate text-xs font-normal text-subtle">{user?.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to={homePath}>
                    <LayoutGrid /> Dashboard
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to={`${homePath}/notifications`}>
                    <Bell /> Notifications
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to={`${homePath}/profile`}>
                    <User /> Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={() => void signOut()}>
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <a className="rdf-si" href="/signin" data-signed-out-only="">
              Sign in
            </a>
          )}
          <a className="rdf-talk" href="/lets-talk" aria-current={talkHere ? 'page' : undefined}>
            Let’s talk<i aria-hidden="true">↗</i>
          </a>
          <button
            className="rdf-burger"
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="rdf-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <span>{open ? 'Close' : 'Menu'}</span>
            <i />
            <i />
          </button>
        </div>
      </header>
      <div className="rdf-menu" id="rdf-menu" aria-hidden={!open} inert={!open}>
        <nav className="rdf-m-links" aria-label="Mobile">
          {[...LINKS, { href: '/lets-talk', label: 'Let’s talk' }].map((l, i) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)}>
              <em>{String(i + 1).padStart(2, '0')}</em>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="rdf-m-foot">
          <a href="/join">Join as an artist →</a>
          {isAuthenticated ? (
            <>
              <Link to={homePath} onClick={() => setOpen(false)}>
                Your dashboard →
              </Link>
              <button type="button" className="rdf-m-out" onClick={() => void signOut()}>
                Sign out
              </button>
            </>
          ) : (
            <a href="/signin">Sign in</a>
          )}
        </div>
      </div>
    </div>
  );
}
