import React, { createContext, useContext, useEffect, useRef, useCallback, useState } from 'react';
import Lenis from 'lenis';
import { useLocation } from 'react-router-dom';
import { gsap, ScrollTrigger, prefersReducedMotion } from '../utils/motion.js';

interface SmoothScrollContextType {
  stopScroll: () => void;
  startScroll: () => void;
  scrollToTop: () => void;
  scrollToTarget: (target: string | HTMLElement, offset?: number) => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextType>({
  stopScroll: () => {},
  startScroll: () => {},
  scrollToTop: () => {},
  scrollToTarget: () => {},
});

export const SmoothScrollProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const lenisRef = useRef<Lenis | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleNativeFallbackScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      setShowBackToTop(scrollTop > 280);
      if (progressBarRef.current) {
        const maxScroll =
          document.documentElement.scrollHeight - document.documentElement.clientHeight;
        const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
        progressBarRef.current.style.transform = `scaleX(${ratio})`;
      }
    };

    if (prefersReducedMotion()) {
      window.addEventListener('scroll', handleNativeFallbackScroll, { passive: true });
      return () => window.removeEventListener('scroll', handleNativeFallbackScroll);
    }

    const lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
      prevent: (node) => {
        if (!(node instanceof Element)) return false;
        return Boolean(node.closest('[data-lenis-prevent]'));
      },
    });

    lenisRef.current = lenis;

    const onLenisScroll = ({ scroll, progress }: { scroll: number; progress: number }) => {
      ScrollTrigger.update();
      setShowBackToTop((prev) => {
        const next = scroll > 280;
        return prev === next ? prev : next;
      });
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${Math.min(1, Math.max(0, progress || 0))})`;
      }
    };

    lenis.on('scroll', onLenisScroll);

    const onTick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(onTick);
      lenis.off('scroll', onLenisScroll);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Reset scroll position cleanly on route changes
  useEffect(() => {
    setShowBackToTop(false);
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = 'scaleX(0)';
    }
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
    ScrollTrigger.refresh();
  }, [location.pathname]);

  const stopScroll = useCallback(() => {
    lenisRef.current?.stop();
  }, []);

  const startScroll = useCallback(() => {
    lenisRef.current?.start();
  }, []);

  const scrollToTop = useCallback(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { duration: 1.1 });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const scrollToTarget = useCallback((target: string | HTMLElement, offset = -82) => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset, duration: 1.05 });
      return;
    }
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY + offset;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  }, []);

  return (
    <SmoothScrollContext.Provider value={{ stopScroll, startScroll, scrollToTop, scrollToTarget }}>
      {/* Sleek Scroll Progress Bar */}
      <div
        ref={progressBarRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: '66px',
          left: 0,
          right: 0,
          height: '2px',
          background: 'linear-gradient(90deg, #294C3A 0%, #B18A52 100%)',
          transformOrigin: 'left center',
          transform: 'scaleX(0)',
          zIndex: 49,
          pointerEvents: 'none',
        }}
      />
      {children}
      {/* Floating Back-to-Top Button powered by Lenis */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label="Scroll back to top"
        title="Back to top"
        style={{
          position: 'fixed',
          bottom: '20px',
          left: '20px',
          zIndex: 45,
          width: '40px',
          height: '40px',
          borderRadius: '999px',
          backgroundColor: '#294C3A',
          color: '#FFFFFF',
          border: '1px solid rgba(177, 138, 82, 0.55)',
          boxShadow: '0 6px 18px rgba(41, 45, 43, 0.2)',
          cursor: 'pointer',
          fontSize: '1rem',
          fontWeight: 800,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: showBackToTop ? 1 : 0,
          transform: showBackToTop ? 'translateY(0)' : 'translateY(12px)',
          pointerEvents: showBackToTop ? 'auto' : 'none',
          transition: 'opacity 0.22s ease, transform 0.22s ease, background-color 0.15s ease',
        }}
      >
        ↑
      </button>
    </SmoothScrollContext.Provider>
  );
};

export const useSmoothScroll = (): SmoothScrollContextType => useContext(SmoothScrollContext);
