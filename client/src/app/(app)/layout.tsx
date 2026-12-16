import type { ReactNode } from 'react';
import { AppShell } from '../app-shell';
import { preloadHomeHero } from '../hero-preload';

/*
  Studio, Space, Console, the account and signing in (migration stage 4):
  Next.js routes of their own, one per entry of the former React Router table,
  rendered in the browser only (see ../app-shell.tsx). The guards and layouts
  are the same components as before - ProtectedRoute, ModuleRoute,
  PermissionRoute, GuestOnlyRoute; SpaceLayout, ArtistLayout, ConsoleLayout,
  StudioCommunityLayout - each in the layout.tsx of the folder it guarded.

  Built ahead: the server's part is the same empty frame for every address.
  The homepage hero preload is index.html's, as the single-page app had it.
*/
export const dynamic = 'force-static';

export default function AppGroupLayout({ children }: { children: ReactNode }) {
  preloadHomeHero();
  return <AppShell>{children}</AppShell>;
}
