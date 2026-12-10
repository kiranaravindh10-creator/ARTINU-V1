/**
 * The query string an address twin renders with: the parameters its page
 * reads, in the order given, first value of each (as URLSearchParams.get
 * returns it). See "Address twins" in src/lib/next-router-bridge.tsx.
 */
export function twinSearch(
  params: Record<string, string | string[] | undefined>,
  keys: readonly string[],
): string {
  const search = new URLSearchParams();
  for (const key of keys) {
    const value = params[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) search.set(key, first);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
