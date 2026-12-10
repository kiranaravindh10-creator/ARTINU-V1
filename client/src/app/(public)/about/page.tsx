import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import AboutView from './view';

/* /about: no data from the API, so the whole page is static. Re-rendered hourly. */
export const revalidate = 3600;

const head = buildPageHead('/about');
export const metadata: Metadata = head.metadata;

export default function AboutRoute() {
  return (
    <>
      <AboutView />
      <JsonLd data={head.jsonLd} />
    </>
  );
}
