/**
 * A space's monogram for when it has no logo: "Nib & Nosh Cafe" → "N&N",
 * "The Test Kitchen" → "TK". Initials only - never a stand-in logo. Kept
 * apart from the map so pages that show a badge do not download Leaflet.
 */
export function monogram(name: string): string {
  const words = name.split(/\s+/).filter((word) => word && !/^(the|cafe|café|restaurant|hotel|bar|kitchen)$/i.test(word));
  const amp = words.indexOf('&');
  if (amp > 0 && words[amp + 1]) return `${words[0]![0]}&${words[amp + 1]![0]}`.toUpperCase();
  return words
    .filter((word) => /\w/.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}
