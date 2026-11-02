import { Link } from 'react-router-dom';
import { Container } from '@/components/layout/primitives';
import { EntityMeta } from '@/components/seo';
import { InSpacesGallery } from '@/features/community/components/InSpacesGallery';

/** ARTINU in Spaces on the public website. */
export default function ArtinuInSpacesPage() {
  return (
    <Container className="space-y-10 py-12 sm:py-16">
      <EntityMeta
        title="ARTINU in Spaces - photographs on real walls | ARTINU"
        description="The cafés, restaurants, offices, homes and hotels where ARTINU photographs hang, with the photographer behind every frame."
        path="/in-spaces"
      />
      <header className="max-w-2xl">
        <p className="font-label text-[0.6875rem] font-medium uppercase tracking-[0.18em] text-bronze">Where the work lives</p>
        <h1 className="mt-3 font-display text-4xl uppercase leading-none tracking-[0.1em] text-ink sm:text-5xl">ARTINU in Spaces</h1>
        <p className="mt-4 text-base leading-relaxed text-ink-soft">
          Every frame below is a photograph by an ARTINU photographer, hanging on a real wall. See where it is, who made it, and{' '}
          <Link to="/community/explore" className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-bronze">find it on the map</Link>.
        </p>
      </header>
      <InSpacesGallery />
    </Container>
  );
}
