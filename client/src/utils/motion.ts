import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

export const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/**
 * Runs a GSAP animation setup inside gsap.context for clean React StrictMode unmount cleanup,
 * automatically skipping animations when prefers-reduced-motion is enabled.
 */
export const createMotionContext = (
  scope: React.RefObject<HTMLElement | null> | Element | undefined,
  setup: () => void
): (() => void) => {
  if (prefersReducedMotion()) {
    return () => {};
  }
  const ctx = gsap.context(setup, scope || undefined);
  return () => ctx.revert();
};
