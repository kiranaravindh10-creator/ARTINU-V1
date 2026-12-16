import * as React from 'react';

/**
 * Where the community's pages live: `/community` on the public site, and
 * `/studio/community` inside a photographer's Studio (StudioCommunityLayout),
 * so following a link between them never drops a photographer out of the
 * Studio. Addresses meant for outside the app - shares, canonical URLs - stay
 * on the public `/community`.
 */
export const CommunityBaseContext = React.createContext('/community');

/** `to('/discover')` → `/community/discover`, or `/studio/community/discover` in the Studio. */
export function useCommunityPath() {
  const base = React.useContext(CommunityBaseContext);
  return React.useCallback((path = '') => `${base}${path}`, [base]);
}
