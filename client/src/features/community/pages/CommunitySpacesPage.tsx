import { EntityMeta } from '@/components/seo';
import { InSpacesGallery } from '@/features/community/components/InSpacesGallery';

/** ARTINU in Spaces inside the community shell. */
export default function CommunitySpacesPage() {
  return (
    <div className="space-y-6">
      <EntityMeta title="ARTINU in Spaces | ARTINU" description="Where ARTINU photographs hang: cafés, offices, homes and hotels." path="/in-spaces" />
      <div>
        <h1 className="font-display text-[1.9rem] uppercase leading-none tracking-[0.12em] text-ink">ARTINU in Spaces</h1>
        <p className="mt-2 text-sm text-muted">Every photograph here hangs on a real wall. Open a frame to see the photograph, or a space to see everything it holds.</p>
      </div>
      <InSpacesGallery compact />
    </div>
  );
}
