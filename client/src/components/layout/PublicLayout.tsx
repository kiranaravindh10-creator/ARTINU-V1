import * as React from 'react';
import { Outlet, useLocation } from '@/lib/router';
import { SiteAssistant } from '@/components/assistant/SiteAssistant';
import { Footer } from '@/components/layout/Footer';
import { PublicNav } from '@/components/layout/PublicNav';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import './site-frame.css';
import { MetaTags } from '@/components/seo';
import { useHydrated } from '@/lib/hydration';

/** Restores the top of the page on navigation, but leaves hash links alone. */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  /*
    Not when a server-rendered page hydrates. That page has been on screen,
    scrollable, since its HTML arrived, and scrolling it to the top once the
    JavaScript runs would throw a reader who had already started back to the
    beginning. Rendered only in the browser - the single-page app, or a page
    reached by navigating - this runs on mount exactly as it always did.
  */
  const skipFirst = React.useRef(!useHydrated());
  React.useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    if (hash) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);
  return null;
}

/*
  Pages a visitor reaches straight from the redesigned pages (Home, Spaces,
  Artists, Gallery, About) wear that site's header, footer and type, so the
  jump does not look like a different website.
*/
const REDESIGN_FRAME = new Set(['/lets-talk']);

/**
 * The public site's frame: navigation, the page, the footer, the help desk.
 *
 * Inside the single-page app it renders the matched route through <Outlet />.
 * The pages Next.js renders natively pass themselves in as `children` (see
 * src/app/(public)/public-shell.tsx); the markup around them is the same.
 */
export function PublicLayout({ children }: { children?: React.ReactNode }) {
  const { pathname } = useLocation();
  const redesigned = REDESIGN_FRAME.has(pathname);
  return (
    <div className={redesigned ? 'rd-skin flex min-h-dvh flex-col bg-canvas' : 'flex min-h-dvh flex-col bg-canvas'}>
      <MetaTags />
      <ScrollToTop />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-canvas"
      >
        Skip to content
      </a>
      {redesigned ? <SiteHeader /> : <PublicNav />}
      <main id="main" className="flex-1">
        {children ?? <Outlet />}
      </main>
      {redesigned ? <SiteFooter /> : <Footer />}
      {/*
        The help desk. Outside <main>, and last, so it is neither part of the
        page's content outline nor in the way of the skip link.
      */}
      <SiteAssistant />
    </div>
  );
}
