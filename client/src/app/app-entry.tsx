'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { activateRouter, createAppRouter, type AppRouter } from '@/routes/router';

/*
  The single-page app, as src/main.tsx mounted it for Vite: its router, inside
  the providers the root layout already renders (src/app/providers.tsx).
  React StrictMode comes from reactStrictMode in next.config.mjs.

  The router is created here, on mount, at the address the app mounted on -
  Next.js has written it by now - and disposed when the app unmounts (a visitor
  moving on to a page Next.js renders natively). Its own links to those pages
  are handed to the Next.js router (see createAppRouter in routes/router.tsx).
*/
export default function AppEntry() {
  const nextRouter = useRouter();
  const [router] = useState<AppRouter>(() =>
    createAppRouter({
      // No scroll from Next.js, as in lib/next-router-bridge.tsx: a public page
      // scrolls itself to the top (PublicLayout's ScrollToTop), the community keeps its place.
      handoff: (href, replace) =>
        replace ? nextRouter.replace(href, { scroll: false }) : nextRouter.push(href, { scroll: false }),
    }),
  );
  // The instance this tree renders is the one DashboardShell reads (in
  // development StrictMode calls the initializer above twice).
  activateRouter(router);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    // Tells the boot panel the app is alive, so it stays hidden.
    window.__ARTINUMounted = true;
    return () => {
      mounted.current = false;
      // After the commit, and not when StrictMode re-runs this effect at once in development.
      setTimeout(() => {
        if (!mounted.current) router.dispose();
      }, 0);
    };
  }, [router]);

  return <RouterProvider router={router} />;
}
