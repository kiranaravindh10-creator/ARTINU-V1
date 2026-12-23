import type { Metadata } from 'next';
import NotFoundView from './[...slug]/not-found-view';

/*
  The "not found" page, sent with a 404 status for every address no route
  claims (see [...slug]/page.tsx) and for any page that calls notFound().
  Its own title; Next.js adds the noindex tag to every 404 itself.
*/
export const metadata: Metadata = {
  title: 'Page not found | ARTINU',
  description: 'This page has moved on. Browse local art in the ARTINU gallery or book a free wall visit.',
};

export default function NotFound() {
  return <NotFoundView />;
}
