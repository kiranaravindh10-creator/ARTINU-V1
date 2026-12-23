import * as React from 'react';
import { Link, useLocation } from '@/lib/router';
import { useAuth } from '@/contexts/AuthContext';
import { WORDMARK_PATHS, WORDMARK_VIEWBOX } from '@/components/layout/wordmark';

/*
  The redesigned site's header, for the pages still built in the app (see
  site-frame.css). Same links, logo and buttons as the header on Home, Spaces,
  Artists, Gallery and About, in its light form. The redesigned pages are
  served whole by route handlers, so links to them are plain anchors.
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
  const { isAuthenticated, homePath } = useAuth();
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
          {isAuthenticated ? (
            <Link className="rdf-si" to={homePath}>
              Your dashboard
            </Link>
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
          {isAuthenticated ? <Link to={homePath}>Your dashboard →</Link> : <a href="/signin">Sign in</a>}
        </div>
      </div>
    </div>
  );
}
