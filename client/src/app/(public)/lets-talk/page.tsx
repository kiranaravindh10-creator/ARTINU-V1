import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import LetsTalkView from './view';

/* Let's Talk: its metadata and frame from the server, its body in the browser (see ./view.tsx). */
export const revalidate = 3600;

const head = buildPageHead('/lets-talk');
export const metadata: Metadata = head.metadata;

export default function LetsTalkRoute() {
  return (
    <>
      <LetsTalkView />
      <JsonLd data={head.jsonLd} />
    </>
  );
}
