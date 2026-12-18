import type { SpaceInstallation } from '@artinu/shared';
import { useQuery } from '@tanstack/react-query';
import { Frame } from 'lucide-react';
import * as React from 'react';
import { Link } from '@/lib/router';
import { cn } from '@/lib/utils';
import { communityService } from '@/services/community.service';
import { describePrint } from '@/features/community/components/GalleryFrame';

/*
  "Framed, and on show in a café" - the mark ARTINU's team puts on a
  photographer's photograph from Console -> ARTINU in Spaces.

  The installations are the public ones (active, in an active space, of a
  published photograph), read from /community/in-spaces for one photographer.
  The same list drives the mark on each photograph, the count on the
  photographer's page and the count in their Studio, so the three never
  disagree.
*/

export interface FramedWork {
  installations: SpaceInstallation[];
  /** Each photograph's installations, newest first. */
  byArtwork: Map<string, SpaceInstallation[]>;
  /** Photographs framed and on show now. */
  photographs: number;
  /** Spaces showing at least one of them. */
  spaces: number;
  isLoading: boolean;
}

export function useFramedWork(artistId: string | null | undefined): FramedWork {
  const { data, isLoading } = useQuery({
    queryKey: ['community', 'in-spaces', { artist: artistId }],
    queryFn: () => communityService.inSpaces({ artist: artistId! }),
    enabled: Boolean(artistId),
    staleTime: 60_000,
  });
  return React.useMemo(() => {
    const installations = data?.installations ?? [];
    const byArtwork = new Map<string, SpaceInstallation[]>();
    for (const item of installations) byArtwork.set(item.artwork.id, [...(byArtwork.get(item.artwork.id) ?? []), item]);
    return {
      installations,
      byArtwork,
      photographs: byArtwork.size,
      spaces: new Set(installations.map((item) => item.location.id)).size,
      isLoading: Boolean(artistId) && isLoading,
    };
  }, [data, artistId, isLoading]);
}

/**
 * Every photograph on a café wall now, for choosing work: the Console's
 * photo picker draws these in a frame so they are not hung twice by mistake.
 * Same public list as above, without the photographer filter.
 */
export function useFramedEverywhere(): Map<string, SpaceInstallation[]> {
  const { data } = useQuery({
    queryKey: ['community', 'in-spaces', {}],
    queryFn: () => communityService.inSpaces({}),
    staleTime: 60_000,
  });
  return React.useMemo(() => {
    const byArtwork = new Map<string, SpaceInstallation[]>();
    for (const item of data?.installations ?? []) byArtwork.set(item.artwork.id, [...(byArtwork.get(item.artwork.id) ?? []), item]);
    return byArtwork;
  }, [data]);
}

export const placeNames = (items: SpaceInstallation[]) => {
  const names = [...new Set(items.map((item) => item.location.name))];
  return names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0];
};

/** The small mark on a photograph's tile: "Framed · Nib & Nosh". */
export function FramedBadge({ items, className }: { items: SpaceInstallation[] | undefined; className?: string }) {
  if (!items?.length) return null;
  const where = placeNames(items);
  return (
    <span
      className={cn(
        'pointer-events-none inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full bg-canvas/90 px-2.5 py-1 text-[0.6875rem] font-medium text-ink shadow-subtle backdrop-blur-sm',
        className,
      )}
      title={`Framed and on show at ${[...new Set(items.map((item) => item.location.name))].join(', ')}`}
    >
      <Frame className="size-3 shrink-0 text-bronze" aria-hidden />
      <span className="truncate">Framed · {where}</span>
    </span>
  );
}

/** On a photograph's own page: where it hangs, and the print it hangs as. */
export function FramedNote({ items, className }: { items: SpaceInstallation[] | undefined; className?: string }) {
  if (!items?.length) return null;
  return (
    <div className={cn('rounded-xl border border-bronze/25 bg-bronze-soft/30 px-4 py-3', className)}>
      <p className="flex items-center gap-2 font-label text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-bronze">
        <Frame className="size-3.5" aria-hidden /> Framed and on show
      </p>
      <ul className="mt-1.5 space-y-1 text-sm text-ink-soft">
        {items.map((item) => {
          const print = describePrint(item.printSize, item.frameOrientation ?? item.artwork.orientation);
          return (
            <li key={item.id}>
              <Link to={`/in-spaces/${item.location.slug}`} className="font-medium text-ink hover:text-bronze">
                {item.location.name}
              </Link>
              , {item.location.city}
              {print ? <span className="text-muted"> · {print}</span> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
