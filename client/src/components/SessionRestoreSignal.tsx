'use client';

import * as React from 'react';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Lifts the "restoring a session" mark (src/app/session-restore.ts) once the
 * session has settled - restored, or found stale and cleared - so the
 * signed-out controls it was hiding show again for a visitor who turned out
 * to be signed out. Before the commit is painted, so nothing flickers.
 *
 * Reads the auth state only; it changes nothing about signing in.
 */
export function SessionRestoreSignal() {
  const { status } = useAuth();
  React.useLayoutEffect(() => {
    if (status !== 'loading') document.documentElement.removeAttribute('data-session');
  }, [status]);
  return null;
}
