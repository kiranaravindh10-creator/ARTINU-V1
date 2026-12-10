import { Navigate } from '@/lib/router';

/*
  Any other address under /community goes to the feed, replacing the history
  entry - the community's `*` route in the former React Router table. Built
  once: it is the same for every address.
*/
export const dynamic = 'force-static';

export default function CommunityElsewhere() {
  return <Navigate to="/community" replace />;
}
