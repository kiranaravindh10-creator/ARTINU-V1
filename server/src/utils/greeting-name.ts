/**
 * Names as people typed them at registration, made fit to greet someone with.
 *
 * Shared by every message that opens with a first name, so "Hi C" and
 * "Dear MADHUSUDHAN" cannot creep back in through one sender that was missed.
 */

const isUpper = (value: string) => /\p{L}/u.test(value) && value === value.toUpperCase();

/** "suraj" -> "Suraj", "SHIJO" -> "Shijo"; mixed case ("McKenzie") is left alone. */
export const capitalise = (word: string) =>
  word === word.toLowerCase() || word === word.toUpperCase()
    ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    : word;

/**
 * The first name a greeting should use.
 *
 * Leading initials ("C Surya sai", "S R Kiran") are passed over, as is a short
 * all-capital tag in front of a name ("TMZ Rehan"). A name typed entirely in
 * capitals or lower case is put in ordinary case. A word with a capital in the
 * middle ("TruSens") is a brand rather than a name, so the next candidate is
 * tried. With nothing usable the answer is "there", as in "Hi there".
 */
export function greetingName(...candidates: (string | null | undefined)[]): string {
  for (const candidate of candidates) {
    const text = candidate?.trim();
    if (!text) continue;

    const shouting = isUpper(text);
    let brand = false;

    for (const raw of text.split(/\s+/)) {
      const word = raw.includes('.') ? raw.split('.').find((part) => part.length >= 2) ?? '' : raw;
      if (word.length < 2 || !/^\p{L}/u.test(word)) continue;
      if (!shouting && isUpper(word) && word.length <= 3) continue;
      if (!shouting && /\p{Ll}\p{Lu}/u.test(word)) {
        brand = true;
        break;
      }
      return capitalise(word);
    }

    if (brand) continue;
  }
  return 'there';
}

/**
 * A whole name for a caption, in ordinary case: "SHIJO ANTONY" -> "Shijo
 * Antony", "sanjana hebbar" -> "Sanjana Hebbar". Initials stay capitals.
 */
export function displayFullName(name: string | null | undefined): string {
  return (name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word.replace(/\./g, '').length <= 1 ? word.toUpperCase() : capitalise(word)))
    .join(' ');
}
