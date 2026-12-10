import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import ApplicationSubmittedView from './view';

/* /join/submitted: no data from the API, so the whole page is static. Re-rendered hourly. */
export const revalidate = 3600;

const head = buildPageHead('/join/submitted');
export const metadata: Metadata = head.metadata;

export default function ApplicationSubmittedRoute() {
  return (
    <>
      <ApplicationSubmittedView />
      <JsonLd data={head.jsonLd} />
    </>
  );
}
