import { notFound } from 'next/navigation';

/*
  Every address no route claims. It answers 404 with the "not found" page
  (app/not-found.tsx), not 200: a made-up address that answered 200 with the
  home page's title looked like a real page to search engines, which then
  index junk addresses as duplicates of the homepage ("soft 404").
*/
export default function NotFoundRoute(): never {
  notFound();
}
