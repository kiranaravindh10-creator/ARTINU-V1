import { createContext, useContext } from 'react';

/**
 * Who writes this page's <head>.
 *
 * `helmet`: the page itself, through MetaTags and EntityMeta (react-helmet-async),
 * once it has rendered in the browser. Every screen that still runs inside the
 * single-page app.
 *
 * `next`: Next.js, from the route's generateMetadata, in the HTML the server
 * sends - the public pages it renders natively. There MetaTags and EntityMeta
 * stand down; writing the same tags again from the browser would give the page
 * two titles, two descriptions and two canonical links.
 */
export type HeadOwner = 'helmet' | 'next';

const HeadOwnerContext = createContext<HeadOwner>('helmet');

export const HeadOwnerProvider = HeadOwnerContext.Provider;

export function useHeadOwner(): HeadOwner {
  return useContext(HeadOwnerContext);
}
