import { LOCATION_CATEGORY_LABELS } from '@artinu/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Globe, Map as MapIcon, Navigation, Phone } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Container } from '@/components/layout/primitives';
import { EntityMeta, NoIndex } from '@/components/seo';
import { Avatar, EmptyState, ErrorState } from '@/components/ui/display';
import { Photo } from '@/components/ui/photo';
import { communityService } from '@/services/community.service';
import { InstalledFrame } from '@/features/community/components/GalleryFrame';
import { monogram } from '@/features/community/components/MapView';

/** One ARTINU space: who it is, where it is, and every photograph on its walls. */
export default function SpaceLocationPage() {
  const { slug = '' } = useParams();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['community', 'location', slug], queryFn: () => communityService.location(slug), retry: false });

  if (isLoading) return <Container className="py-16"><div className="h-80 animate-pulse rounded-2xl bg-sand-soft" /></Container>;
  if (isError || !data) {
    return (
      <Container className="py-16">
        <NoIndex />
        <ErrorState title="This space is not available" error={error} onRetry={() => void refetch()} />
      </Container>
    );
  }

  const address = [data.addressLine1, data.addressLine2, data.city, [data.state, data.pin].filter(Boolean).join(' '), data.country].filter(Boolean).join(', ');
  return (
    <Container className="space-y-12 py-10 sm:py-14">
      <EntityMeta title={`${data.name} - ARTINU in Spaces | ARTINU`} description={`ARTINU photographs at ${data.name}, ${address}.`} path={`/in-spaces/${data.slug}`} image={data.coverUrl} />
      <Link to="/in-spaces" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> ARTINU in Spaces
      </Link>

      <header className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div className="overflow-hidden rounded-2xl bg-sand shadow-card">
          {data.coverUrl ? <Photo src={data.coverUrl} alt={data.name} priority className="aspect-[4/3] w-full" /> : <div className="flex aspect-[4/3] items-center justify-center font-display text-6xl text-bronze-deep">{monogram(data.name)}</div>}
        </div>
        <div className="space-y-5">
          <div className="flex size-16 items-center justify-center overflow-hidden rounded-full border-[3px] border-bronze bg-surface shadow-subtle">
            {data.logoUrl ? <img src={data.logoUrl} alt={`${data.name} logo`} className="size-full object-contain p-2" /> : <span className="font-display text-xl text-bronze-deep">{monogram(data.name)}</span>}
          </div>
          <div>
            <p className="font-label text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-bronze">{LOCATION_CATEGORY_LABELS[data.category]} · ARTINU space</p>
            <h1 className="mt-2 font-display text-4xl leading-tight text-ink">{data.name}</h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">{address}</p>
          </div>
          {data.description && <p className="text-[0.9375rem] leading-relaxed text-ink-soft">{data.description}</p>}
          <div className="flex flex-wrap gap-2 text-sm">
            {data.mapsUrl && <a href={data.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-ink-soft hover:border-ink/40 hover:text-ink"><Navigation className="size-4" /> Directions</a>}
            {data.websiteUrl && <a href={data.websiteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-ink-soft hover:border-ink/40 hover:text-ink"><Globe className="size-4" /> Website</a>}
            {data.phone && <a href={`tel:${data.phone.replace(/\s+/g, '')}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-ink-soft hover:border-ink/40 hover:text-ink"><Phone className="size-4" /> {data.phone}</a>}
            <Link to="/community/explore" className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-ink-soft hover:border-ink/40 hover:text-ink"><MapIcon className="size-4" /> On the map</Link>
          </div>
          <dl className="grid grid-cols-2 gap-4 border-t border-line-soft pt-5">
            <div><dt className="text-xs uppercase tracking-[0.12em] text-subtle">On display</dt><dd className="font-display text-2xl text-ink">{data.installationCount}</dd></div>
            <div><dt className="text-xs uppercase tracking-[0.12em] text-subtle">Photographers</dt><dd className="font-display text-2xl text-ink">{data.photographerCount}</dd></div>
          </dl>
        </div>
      </header>

      {data.photoUrls.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl text-ink">The installation, on site</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {data.photoUrls.map((url, index) => (
              <div key={url} className="aspect-[4/5] overflow-hidden rounded-xl bg-sand">
                <Photo src={url} alt={`${data.name} - photograph ${index + 1} of the ARTINU installation`} className="size-full" />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-6">
        <h2 className="font-display text-2xl text-ink">Photographs on the walls</h2>
        {data.installations.length === 0 ? (
          <EmptyState title="No photographs are recorded here yet" description="ARTINU lists each photograph here once it is recorded as installed in this space." />
        ) : (
          <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {data.installations.map((item) => <InstalledFrame key={item.id} item={item} showSpace={false} />)}
          </div>
        )}
      </section>

      {data.photographers.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl text-ink">The photographers</h2>
          <div className="flex flex-wrap gap-3">
            {data.photographers.map((artist) => (
              <Link key={artist.id} to={`/artists/${artist.slug}`} className="flex items-center gap-2.5 rounded-full border border-line-soft bg-surface py-1.5 pl-1.5 pr-4 text-sm text-ink hover:border-bronze/40 hover:text-bronze">
                <Avatar name={artist.name} src={artist.avatarUrl} className="size-8" /> {artist.name}
              </Link>
            ))}
          </div>
        </section>
      )}
    </Container>
  );
}
