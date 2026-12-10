import { RotateCw } from 'lucide-react';
import { Link } from '@/lib/router';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/button';
import { Container } from '@/components/layout/primitives';

/** Shown while a route chunk loads. Deliberately quiet — no spinner flash. */
export function RouteFallback() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center" role="status" aria-live="polite">
      <span className="sr-only">Loading</span>
      <span className="size-1.5 animate-pulse rounded-full bg-bronze" aria-hidden />
    </div>
  );
}

/** Anything a route throws lands here rather than a white screen. */
/** A screen that failed to render. Given the error by each route group's error.tsx. */
export function RouteError({ error }: { error?: unknown }) {
  const status =
    typeof error === 'object' && error !== null && typeof (error as { status?: unknown }).status === 'number'
      ? (error as { status: number }).status
      : null;
  const title =
    status === 404 ? 'We could not find that page.' : 'Something went wrong on our side.';
  const detail =
    error instanceof Error
      ? error.message
      : status !== null && typeof (error as { statusText?: unknown }).statusText === 'string'
        ? (error as { statusText: string }).statusText
        : 'An unexpected error interrupted this page.';

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <Container className="py-8">
        <Logo />
      </Container>
      <Container className="flex flex-1 flex-col items-start justify-center gap-5 pb-24">
        <p className="eyebrow">{status ? `Error ${status}` : 'Error'}</p>
        <h1 className="max-w-2xl font-display text-4xl leading-[1.1] text-ink sm:text-5xl">
          {title}
        </h1>
        <p className="prose-quiet">{detail}</p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button onClick={() => window.location.reload()}>
            <RotateCw /> Try again
          </Button>
          <Button variant="outline" asChild>
            <Link to="/">Back to home</Link>
          </Button>
        </div>
      </Container>
    </div>
  );
}
