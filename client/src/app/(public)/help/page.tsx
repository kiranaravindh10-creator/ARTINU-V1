import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import HelpView from './view';

/* /help: no data from the API, so the whole page is static. Re-rendered hourly. */
export const revalidate = 3600;

const head = buildPageHead('/help');
export const metadata: Metadata = head.metadata;

export default function HelpRoute() {
  return (
    <>
      <HelpView />
      <JsonLd data={head.jsonLd} />
    </>
  );
}
