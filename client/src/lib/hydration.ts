import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * False on the server and while React is hydrating server-rendered HTML; true
 * from the next render on. In a screen rendered only in the browser it is true
 * from the start.
 *
 * For state that only the browser can know - something in localStorage, say.
 * The first render in the browser has to match the HTML the server sent, or
 * React throws the page away and renders it again from scratch. Reading
 * browser-only state behind this keeps that first render identical and lets
 * the browser's value arrive one render later.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
