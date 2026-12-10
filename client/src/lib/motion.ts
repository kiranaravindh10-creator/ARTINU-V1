import { useReducedMotion as useFramerReducedMotion } from 'framer-motion';
import { useHydrated } from '@/lib/hydration';

/**
 * framer-motion's useReducedMotion, safe in a page rendered on the server.
 *
 * The server cannot know whether the visitor asked for reduced motion, so it
 * renders the page as framer-motion does on the server (no preference: the
 * full-motion version). framer-motion then answers from the browser's setting
 * on the very first render - and for a visitor who asked for reduced motion
 * that first render no longer matched the HTML, so React threw the page away
 * and rendered it again from scratch.
 *
 * While hydrating this gives the server's answer; from the next render on, the
 * visitor's own setting, which is what the components use from then on. In a
 * screen rendered only in the browser it is the visitor's setting from the
 * start, exactly as before.
 *
 * Use it where the preference changes what is rendered - text, elements, a
 * starting state (Typewriter, CountUp, the reveal helpers, the homepage hero).
 * Where it only shapes animation values that framer-motion itself writes to the
 * element, framer-motion's own hook is the right one and AboutPage keeps it:
 * its scroll-linked values are fixed when they are created, so they must start
 * from the visitor's real setting, and framer-motion overwrites the server's
 * inline styles for them on its first frame.
 */
export function useReducedMotion(): boolean | null {
  const reduced = useFramerReducedMotion();
  return useHydrated() ? reduced : null;
}
