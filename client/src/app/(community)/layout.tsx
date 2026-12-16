import type { ReactNode } from 'react';
import { CommunityShell } from './community-shell';

/*
  The community's pages, rendered by Next.js (migration stage 3), inside the
  same shell the single-page app gave them: navigation on the left, the page in
  the middle, the community sidebar on the right; on phones a top bar and the
  five main places at the bottom.

  What the server renders is everything that is the same for every visitor:
  the shell, each page's heading and controls, its loading placeholders and
  its <head>. What depends on the visitor stays in the browser, exactly as
  before: the feed and a photograph's page are personal (whether you have
  appreciated or saved a photograph, whom you follow, what is recommended to
  you - the API answers per visitor, from the browser's visitor id or the
  session token, neither of which the server has), and the map is a browser
  library. The photographs on ARTINU in Spaces are the same for everyone, so
  that page arrives with them.

  The same pages inside a photographer's Studio (/studio/community) are still
  the single-page app's until stage 4.
*/
export default function CommunityGroupLayout({ children }: { children: ReactNode }) {
  return <CommunityShell>{children}</CommunityShell>;
}
