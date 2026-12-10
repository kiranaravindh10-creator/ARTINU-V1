import type { Metadata } from 'next';
import { artistsMetadata, renderArtists } from './render-artists';

/*
  The artists directory: featured photographers and the first page of the
  unfiltered directory, with ArtistsPage's keys and calls. A ?genre= or ?q=
  address is served by a twin of this page, filtered on the server; see
  render-artists.tsx.
*/
export const revalidate = 60;

export const metadata: Metadata = artistsMetadata;

export default function ArtistsRoute() {
  return renderArtists();
}
