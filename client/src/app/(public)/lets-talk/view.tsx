'use client';

import LetsTalkPage from '@/features/public/pages/LetsTalkPage';
import { useHydrated } from '@/lib/hydration';
import { RouteFallback } from '@/routes/route-states';

/*
  Let's Talk is the one public page whose body is not rendered on the server.

  Its first render depends on two things only the browser knows: the address's
  ?type= (which space the visitor is booking for - it sets the form and the
  photograph at the top, once, from the first render) and today's date (the
  booking calendar's month and which days are past). A page rendered on the
  server on one day and hydrated on another would not match, and ?type= would
  arrive too late for the form. So the server sends the frame, the metadata
  and the same quiet placeholder the single-page app showed while a page
  loaded, and the page renders in the browser straight after hydration -
  with exactly the first render it has always had. Reached by navigating
  within the site, it renders at once.
*/
export default function LetsTalkView() {
  const hydrated = useHydrated();
  if (hydrated) return <LetsTalkPage />;
  /*
    The placeholder holds a full screen of height. Short, it let the footer
    show halfway up the screen and then jump down when the page drew - a
    layout shift Google counts against the page (CLS 0.17).
  */
  return (
    <div className="min-h-dvh">
      <RouteFallback />
    </div>
  );
}
