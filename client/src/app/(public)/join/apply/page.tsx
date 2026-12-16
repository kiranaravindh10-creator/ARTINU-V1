import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import ApplyView from './view';

/* /join/apply: no data from the API, so the whole page is static. Re-rendered hourly. */
export const revalidate = 3600;

const head = buildPageHead('/join/apply');
export const metadata: Metadata = head.metadata;

export default function ApplyRoute() {
  return (
    <>
      <ApplyView />
      <JsonLd data={head.jsonLd} />
    </>
  );
}
