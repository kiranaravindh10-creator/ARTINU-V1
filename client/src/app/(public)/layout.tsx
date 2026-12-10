import type { ReactNode } from 'react';
import { PublicShell } from './public-shell';

/*
  The public website, rendered by Next.js (migration stage 2): the homepage,
  Spaces, the gallery and each photograph, artists and each photographer,
  About, Let's Talk, Join, ARTINU in Spaces, Legal and Help. Each is a route
  of its own, rendered on the server with its own metadata.

  This layout stays mounted while a visitor moves between them, as the
  single-page app's PublicLayout did: the navigation and footer do not re-render.
*/
export default function PublicPagesLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
