import { preloadHomeHero } from '../hero-preload';
import NotFoundView from './not-found-view';

/*
  Every address no route claims: the "not found" page in the public frame,
  answered 200 as the single-page app answered it (index.html for every
  address), and rendered in the browser as it was. Built once: it is the same
  for every address. The homepage hero preload is index.html's.
*/
export const dynamic = 'force-static';

export default function NotFoundRoute() {
  preloadHomeHero();
  return <NotFoundView />;
}
