import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { buildPageHead, JsonLd } from '@/lib/page-head';
import { qk } from '@/lib/query-keys';
import { ServerPrefetch } from '@/lib/server-prefetch';
import { catalogService } from '@/services/catalog.service';
import JoinView from './view';

/* Join: the members' work and the community figures, with JoinPage's keys and calls. */
export const revalidate = 60;

const head = buildPageHead('/join');
export const metadata: Metadata = head.metadata;

export default async function JoinRoute() {
  const data = new ServerPrefetch();
  await Promise.all([
    data.query(qk.gallery({ sort: 'latest', pageSize: 4, joinPage: true }), () =>
      catalogService.gallery({ sort: 'latest', pageSize: 4 }),
    ),
    data.query(['join', 'community-proof'], () => catalogService.artists({ pageSize: 4 })),
  ]);

  return (
    <>
      <HydrationBoundary state={data.dehydrate()}>
        <JoinView />
      </HydrationBoundary>
      <JsonLd data={head.jsonLd} />
    </>
  );
}
