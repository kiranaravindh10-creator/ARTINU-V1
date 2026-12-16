import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import LegalView from './view';

/*
  The legal documents. The text lives in LegalPage itself, so every document is
  static; any other /legal/... address renders LegalPage's own "we don't have
  that document" on first request, as before.

  The list mirrors the keys of DOCUMENTS in features/public/pages/LegalPage.tsx,
  which cannot be imported here (it is a browser component). A document missing
  from this list still works; it is just rendered on first request instead of
  at build.
*/
export const revalidate = 3600;
export const dynamicParams = true;

export function generateStaticParams() {
  return ['privacy', 'terms', 'refund', 'cookies', 'community'].map((document) => ({ document }));
}

type Params = { params: Promise<{ document: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { document } = await params;
  return buildPageHead(`/legal/${document}`).metadata;
}

export default async function LegalRoute({ params }: Params) {
  const { document } = await params;
  return (
    <>
      <LegalView />
      <JsonLd data={buildPageHead(`/legal/${document}`).jsonLd} />
    </>
  );
}
