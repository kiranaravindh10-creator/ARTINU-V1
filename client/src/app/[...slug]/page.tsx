import { preloadHomeHero } from '../hero-preload';
import { ClientApp } from './client-app';

/*
  Every address that is not one of the natively rendered public pages: sign-in
  and registration, the community, Studio, Space, the Console, and "not found".
  These are still the single-page app (stages 3 and 4 move them over).

  The same static shell for all of them, as index.html was - so it is rendered
  once and served from the cache. The session token lives in the browser, so
  the server could not render a signed-in screen even if it tried.
*/
export const dynamic = 'force-static';

export default function CatchAllPage() {
  preloadHomeHero();
  return <ClientApp />;
}
