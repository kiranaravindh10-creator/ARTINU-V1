import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import SpacesView from './view';

/* /spaces: no data from the API, so the whole page is static. Re-rendered hourly. */
export const revalidate = 3600;

const head = buildPageHead('/spaces');
export const metadata: Metadata = head.metadata;

export default function SpacesRoute() {
  return (
    <>
      <SpacesView />
      <JsonLd data={head.jsonLd} />
    </>
  );
}
