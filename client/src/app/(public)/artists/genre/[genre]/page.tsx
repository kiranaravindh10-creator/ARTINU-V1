import { ART_STYLES } from '@artinu/shared';
import type { Metadata } from 'next';
import { artistsMetadata, renderArtists } from '../../render-artists';

/*
  /artists?genre=<genre> (without ?q=), rewritten here by next.config.mjs.
  Built ahead for every genre the chips offer, and on demand for any other
  value (ArtistsPage shows its own "no artists match" for those), then kept
  fresh like /artists. A visitor never sees this path: it redirects to the
  address it serves.
*/
export const revalidate = 60;
export const dynamicParams = true;

export function generateStaticParams() {
  return ['all', ...ART_STYLES].map((genre) => ({ genre }));
}

export const metadata: Metadata = artistsMetadata;

export default async function ArtistsByGenreRoute({ params }: { params: Promise<{ genre: string }> }) {
  const { genre } = await params;
  return renderArtists({ genre, search: `?${new URLSearchParams({ genre })}` });
}
