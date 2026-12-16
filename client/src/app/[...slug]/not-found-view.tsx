'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import NotFoundPage from '@/features/public/pages/NotFoundPage';
import { AppShell } from '../app-shell';

/*
  React Router matched addresses without regard to case, so /About showed the
  About page; Next.js routes are case-sensitive. An address that reaches here
  with capitals is sent on to its lowercase form (replacing the history
  entry), which lands on the page it always showed - or on this page again,
  in lowercase, if there is none. Every route's own path is lowercase; this
  only ever sees addresses no route claimed.
*/
export default function NotFoundView() {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const lowercase = pathname.toLowerCase();
  const misCased = lowercase !== pathname;

  useEffect(() => {
    if (misCased) router.replace(`${lowercase}${window.location.search}${window.location.hash}`, { scroll: false });
  }, [misCased, lowercase, router]);

  return <AppShell>{misCased ? null : <PublicLayout><NotFoundPage /></PublicLayout>}</AppShell>;
}
