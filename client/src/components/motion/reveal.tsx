import { motion, type Variants } from 'framer-motion';
// Hydration-safe in server-rendered pages; see lib/motion.ts.
import { useReducedMotion } from '@/lib/motion';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Motion here communicates state and sequence, never decoration:
 * content arrives from slightly below as it enters the viewport, once.
 * With reduced motion requested, everything simply appears.
 */

export const EASE = [0.22, 1, 0.36, 1] as const;

/*
  data-reveal: reduced motion for server-rendered pages.

  A page rendered on the server cannot know the visitor asked for reduced
  motion, so its HTML carries the full-motion starting state - and the
  starting state is what framer-motion keeps when the preference arrives one
  render later (lib/motion.ts). A StaggerItem, which has no animation at all
  with reduced motion, would be left invisible and 14px low. The rules in
  globals.css (search "data-reveal") give these elements their reduced-motion
  appearance from the first paint, before any script runs:
    fade     - no movement; the fade still plays, as before (Reveal, PageTransition)
    instant  - simply there, no fade either, as before (StaggerItem)
  In a screen rendered only in the browser the rules change nothing: there the
  components start from their reduced-motion state anyway.
*/

export function Reveal({
  children,
  className,
  delay = 0,
  y = 16,
  once = true,
  as = 'div',
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  once?: boolean;
  as?: 'div' | 'section' | 'li' | 'span' | 'article';
}) {
  const reduced = useReducedMotion();
  const Component = motion[as];

  return (
    <Component
      data-reveal="fade"
      className={className}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, amount: 0.15, margin: '0px 0px -80px 0px' }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </Component>
  );
}

const staggerParent: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};

const staggerChild: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
};

export function Stagger({
  children,
  className,
  amount = 0.15,
}: {
  children: React.ReactNode;
  className?: string;
  amount?: number;
}) {
  return (
    <motion.div
      className={className}
      variants={staggerParent}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
  as = 'div',
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'li' | 'article';
}) {
  const reduced = useReducedMotion();
  const Component = motion[as];
  return (
    <Component data-reveal="instant" className={className} variants={reduced ? undefined : staggerChild}>
      {children}
    </Component>
  );
}

/** Page-level entrance for routed views. */
export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      data-reveal="fade"
      className={cn('min-h-[60vh]', className)}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** Counts up to a number when scrolled into view — used by the stat band. */
export function CountUp({
  value,
  suffix = '',
  prefix = '',
  duration = 1400,
  className,
}: {
  value: number;
  suffix?: string;
  prefix?: string;
  duration?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = React.useState(reduced ? value : 0);
  const ref = React.useRef<HTMLSpanElement>(null);
  const started = React.useRef(false);

  React.useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || started.current) return;
        started.current = true;

        const start = performance.now();
        const tick = (now: number) => {
          const progress = Math.min(1, (now - start) / duration);
          // Same ease as the reveal, so numbers settle with the content.
          const eased = 1 - Math.pow(1 - progress, 3);
          setDisplay(Math.round(value * eased));
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [value, duration, reduced]);

  return (
    <span ref={ref} className={className}>
      {prefix}
      {display.toLocaleString('en-IN')}
      {suffix}
    </span>
  );
}
