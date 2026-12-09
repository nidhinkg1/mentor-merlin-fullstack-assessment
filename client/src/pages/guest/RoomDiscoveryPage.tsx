import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'motion/react';
import type { RoomType, AvailableRoomResult, AvailabilitySearchResponse, Reservation, RoomRatingSummary } from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { LoadingSpinner, ErrorMessage, EmptyState } from '../../components/common/Feedback.js';
import { BookingModal } from '../../components/guest/BookingModal.js';
import { RoomReviewsModal } from '../../components/guest/RoomReviewsModal.js';
import { useSmoothScroll } from '../../context/SmoothScrollContext.js';
import { gsap, ScrollTrigger, createMotionContext } from '../../utils/motion.js';

export const RoomDiscoveryPage: React.FC = () => {
  // Format today's date in YYYY-MM-DD
  const getTodayString = (): string => {
    const now = new Date();
    return now.toISOString().split('T')[0] as string;
  };

  // Format tomorrow's date in YYYY-MM-DD
  const getTomorrowString = (): string => {
    const tmrw = new Date();
    tmrw.setDate(tmrw.getDate() + 1);
    return tmrw.toISOString().split('T')[0] as string;
  };

  // Search parameters
  const [checkIn, setCheckIn] = useState<string>(getTodayString());
  const [checkOut, setCheckOut] = useState<string>(getTomorrowString());
  const [guestCount, setGuestCount] = useState<number>(2);
  const [roomCount, setRoomCount] = useState<number>(1);

  // Data states
  const [allRooms, setAllRooms] = useState<RoomType[]>([]);
  const [searchResults, setSearchResults] = useState<AvailableRoomResult[] | null>(null);
  const [nights, setNights] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Booking Modal State
  const [selectedRoom, setSelectedRoom] = useState<RoomType | null>(null);
  const [selectedAvailableCount, setSelectedAvailableCount] = useState<number>(1);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // Open Ratings & Reviews Modal State
  const [ratingSummary, setRatingSummary] = useState<Record<string, RoomRatingSummary>>({});
  const [reviewsModalRoom, setReviewsModalRoom] = useState<RoomType | null>(null);

  // Claimed Promo Code Sync State (from 55s Post-Login Promo Modal)
  const [selectedPromoCode, setSelectedPromoCode] = useState<string>(
    () => sessionStorage.getItem('mm_claimed_promo_code') || ''
  );
  const [promoClaimNotice, setPromoClaimNotice] = useState<string | null>(null);
  const [openFaqSet, setOpenFaqSet] = useState<Set<number>>(() => new Set([0]));
  const pageRef = useRef<HTMLElement | null>(null);
  const { scrollToTarget } = useSmoothScroll();

  const toggleFaqItem = (index: number) => {
    setOpenFaqSet((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const toggleAllFaqs = () => {
    setOpenFaqSet((prev) => (prev.size === 7 ? new Set() : new Set([0, 1, 2, 3, 4, 5, 6])));
  };

  const handleLenisAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    e.preventDefault();
    scrollToTarget(targetId, -84);
  };

  // Fallback room photo and hero backdrop URL
  const defaultRoomImage = 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80';
  const heroBackgroundImage = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1920&q=80';

  // Generate responsive srcSet variants for Unsplash URLs while leaving custom URLs untouched
  const buildUnsplashSrcSet = (imageUrl: string, widths: readonly number[]): string | undefined => {
    try {
      const parsed = new URL(imageUrl);
      if (!parsed.hostname.endsWith('unsplash.com')) {
        return undefined;
      }
      return widths
        .map((width) => {
          const variant = new URL(imageUrl);
          variant.searchParams.set('w', String(width));
          if (!variant.searchParams.has('auto')) variant.searchParams.set('auto', 'format');
          if (!variant.searchParams.has('fit')) variant.searchParams.set('fit', 'crop');
          if (!variant.searchParams.has('q')) variant.searchParams.set('q', '80');
          return `${variant.toString()} ${width}w`;
        })
        .join(', ');
    } catch {
      return undefined;
    }
  };

  // Load all rooms initially for catalog display
  const fetchAllRooms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ success: boolean; data: RoomType[] }>('/rooms');
      if (res.data) {
        setAllRooms(res.data);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load available room accommodations.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRatingSummary = useCallback(async () => {
    try {
      const res = await api.get<{ success: boolean; data: Record<string, RoomRatingSummary> }>('/reviews/summary');
      setRatingSummary(res.data || {});
    } catch {
      // Non-blocking: catalog still renders cleanly without ratings
    }
  }, []);

  useEffect(() => {
    fetchAllRooms();
    fetchRatingSummary();
  }, [fetchAllRooms, fetchRatingSummary]);

  useEffect(() => {
    const onPromoClaimed = (e: Event) => {
      const code = (e as CustomEvent<string>).detail;
      if (typeof code === 'string' && code) {
        setSelectedPromoCode(code);
        setPromoClaimNotice(`Coupon ${code} claimed & copied — it will auto-fill when you book any room.`);
        setTimeout(() => setPromoClaimNotice(null), 7000);
      }
    };
    window.addEventListener('mm:promo-claimed', onPromoClaimed);
    return () => window.removeEventListener('mm:promo-claimed', onPromoClaimed);
  }, []);

  // Hero and floating search bar entrance (with safe visible fallback)
  useEffect(() => {
    let fallbackTimer: number | undefined;
    const revertMotion = createMotionContext(pageRef, () => {
      gsap.from('[data-hero-animate]', {
        y: 16,
        opacity: 0,
        duration: 0.5,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.search-floating-wrapper', {
        y: 14,
        opacity: 0,
        duration: 0.45,
        delay: 0.16,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.to('[data-hero-bg]', {
        yPercent: 18,
        ease: 'none',
        scrollTrigger: {
          trigger: '[data-hero-section]',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
      gsap.to('[data-hero-content]', {
        y: -22,
        opacity: 0.35,
        ease: 'none',
        scrollTrigger: {
          trigger: '[data-hero-section]',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
    });

    fallbackTimer = window.setTimeout(() => {
      if (!pageRef.current) return;
      const animatedEls = pageRef.current.querySelectorAll<HTMLElement>(
        '[data-hero-animate], .search-floating-wrapper'
      );
      animatedEls.forEach((el) => {
        if (parseFloat(window.getComputedStyle(el).opacity) < 0.99) {
          gsap.set(el, { opacity: 1, y: 0, clearProps: 'transform,opacity' });
        }
      });
    }, 1200);

    return () => {
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      revertMotion();
    };
  }, []);

  // ScrollTrigger reveal for room cards (with safe visible fallback)
  useEffect(() => {
    if (loading || searchLoading) return;
    let fallbackTimer: number | undefined;
    const revertMotion = createMotionContext(pageRef, () => {
      const cards = gsap.utils.toArray<HTMLElement>('.room-card-responsive');
      if (cards.length === 0) return;
      gsap.set(cards, { opacity: 0, y: 18 });
      ScrollTrigger.batch(cards, {
        start: 'top 92%',
        once: true,
        onEnter: (batch) => {
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            duration: 0.45,
            stagger: 0.07,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          });
        },
      });
      ScrollTrigger.refresh();
    });

    fallbackTimer = window.setTimeout(() => {
      if (!pageRef.current) return;
      const cards = pageRef.current.querySelectorAll<HTMLElement>('.room-card-responsive');
      cards.forEach((card) => {
        if (parseFloat(window.getComputedStyle(card).opacity) < 0.99) {
          gsap.to(card, {
            opacity: 1,
            y: 0,
            duration: 0.25,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            overwrite: 'auto',
          });
        }
      });
    }, 1200);

    return () => {
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      revertMotion();
    };
  }, [loading, searchLoading, allRooms.length, searchResults]);

  // GSAP ScrollTrigger entrance for FAQ Concierge Guide and 7 accordion items (with visible fallback)
  useEffect(() => {
    let fallbackTimer: number | undefined;
    const revertMotion = createMotionContext(pageRef, () => {
      const faqAside = pageRef.current?.querySelector<HTMLElement>('.faq-gsap-aside');
      const faqItems = gsap.utils.toArray<HTMLElement>('.faq-gsap-item');
      if (faqAside) {
        gsap.from(faqAside, {
          y: 18,
          opacity: 0,
          duration: 0.45,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '#booking-faq',
            start: 'top 88%',
            once: true,
          },
        });
      }
      if (faqItems.length > 0) {
        gsap.set(faqItems, { opacity: 0, y: 16 });
        ScrollTrigger.batch(faqItems, {
          start: 'top 92%',
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              duration: 0.42,
              stagger: 0.06,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
            });
          },
        });
      }
    });

    fallbackTimer = window.setTimeout(() => {
      if (!pageRef.current) return;
      const els = pageRef.current.querySelectorAll<HTMLElement>('.faq-gsap-aside, .faq-gsap-item');
      els.forEach((el) => {
        if (parseFloat(window.getComputedStyle(el).opacity) < 0.99) {
          gsap.set(el, { opacity: 1, y: 0, clearProps: 'transform,opacity' });
        }
      });
    }, 1200);

    return () => {
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      revertMotion();
    };
  }, []);

  // Execute Availability Search
  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    // Validation
    if (!checkIn || !checkOut) {
      setError('Please select both check-in and check-out dates.');
      return;
    }

    if (new Date(checkOut).getTime() <= new Date(checkIn).getTime()) {
      setError('Check-out date must be after check-in date.');
      return;
    }

    const diffDays = Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays > 30) {
      setError('Maximum stay duration is 30 nights. For longer stays, please contact hotel reservations.');
      return;
    }

    setSearchLoading(true);

    try {
      const queryParams = new URLSearchParams({
        checkIn,
        checkOut,
        guestCount: guestCount.toString(),
        roomCount: roomCount.toString(),
      });

      const res = await api.get<AvailabilitySearchResponse>(`/availability/search?${queryParams.toString()}`);
      if (res.data) {
        setSearchResults(res.data);
        setNights(res.dateRange?.nights || 1);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Error querying real-time hotel availability.');
      }
      setSearchResults(null);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleOpenBooking = (room: RoomType, availableCount: number) => {
    setSelectedRoom(room);
    setSelectedAvailableCount(availableCount);
    setIsModalOpen(true);
  };

  const handleBookingSuccess = (_res: Reservation) => {
    if (searchResults !== null) {
      handleSearch();
    }
  };

  return (
    <main ref={pageRef} style={{ backgroundColor: '#F8F7F3', minHeight: 'calc(100vh - 66px)', paddingBottom: '60px' }}>
      {/* AGODA-INSPIRED HERO BANNER WITH REFINED FOREST GREEN TONE */}
      <div
        data-hero-section
        style={{
          position: 'relative',
          minHeight: '340px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          padding: '48px 20px 60px',
          color: '#FFFFFF',
        }}
      >
        <div
          data-hero-bg
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: '-15% 0',
            willChange: 'transform',
          }}
        >
          <img
            src={heroBackgroundImage}
            srcSet={buildUnsplashSrcSet(heroBackgroundImage, [640, 1200, 1920])}
            sizes="100vw"
            alt=""
            fetchPriority="high"
            decoding="async"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: 'center',
              display: 'block',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: 'linear-gradient(rgba(41, 76, 58, 0.72), rgba(31, 58, 44, 0.88))',
            }}
          />
        </div>
        <div data-hero-content style={{ position: 'relative', zIndex: 1, maxWidth: '820px', width: '100%' }}>
          <div
            data-hero-animate
            style={{
              display: 'inline-block',
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              border: '1px solid rgba(177, 138, 82, 0.5)',
              backdropFilter: 'blur(4px)',
              color: '#F8F7F3',
              padding: '4px 14px',
              borderRadius: '4px',
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: '14px',
            }}
          >
            ★ 5-Star Luxury Resort & Residences ★
          </div>
          <h1 data-hero-animate className="hero-title">
            Mentor Merlin Hotel &amp; Resort
            <span
              style={{
                display: 'block',
                fontSize: 'clamp(0.95rem, 1.8vw, 1.2rem)',
                fontWeight: 600,
                letterSpacing: '0.01em',
                color: '#F8F7F3',
                marginTop: '6px',
              }}
            >
              — Luxury Suites &amp; Direct Reservations
            </span>
          </h1>
          <p data-hero-animate className="hero-subtitle">
            Guaranteed lowest rates, verified real-time room inventory, and instant reservation confirmation.
          </p>
          <nav
            data-hero-animate
            aria-label="Page sections"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '10px',
              marginTop: '18px',
            }}
          >
            <a
              href="#check-availability"
              onClick={(e) => handleLenisAnchorClick(e, '#check-availability')}
              style={{
                padding: '7px 14px',
                borderRadius: '999px',
                backgroundColor: 'rgba(255, 255, 255, 0.14)',
                border: '1px solid rgba(255, 255, 255, 0.32)',
                color: '#FFFFFF',
                fontSize: '0.8125rem',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Check Availability
            </a>
            <a
              href="#rooms-suites"
              onClick={(e) => handleLenisAnchorClick(e, '#rooms-suites')}
              style={{
                padding: '7px 14px',
                borderRadius: '999px',
                backgroundColor: 'rgba(255, 255, 255, 0.14)',
                border: '1px solid rgba(255, 255, 255, 0.32)',
                color: '#FFFFFF',
                fontSize: '0.8125rem',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Rooms &amp; Suites
            </a>
            <a
              href="#booking-faq"
              onClick={(e) => handleLenisAnchorClick(e, '#booking-faq')}
              style={{
                padding: '7px 14px',
                borderRadius: '999px',
                backgroundColor: 'rgba(177, 138, 82, 0.25)',
                border: '1px solid rgba(177, 138, 82, 0.6)',
                color: '#F8F7F3',
                fontSize: '0.8125rem',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Booking FAQ &amp; Policies
            </a>
          </nav>
        </div>
      </div>

      {/* PROMINENT HORIZONTAL AGODA SEARCH BAR (FLOATING OVER HERO) */}
      <section id="check-availability" aria-labelledby="availability-search-heading" className="search-floating-wrapper">
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '8px',
            boxShadow: '0 10px 25px -4px rgba(41, 45, 43, 0.08), 0 4px 6px -2px rgba(41, 45, 43, 0.04)',
            border: '1px solid #E7E6E0',
            padding: '20px 24px',
          }}
        >
          <h2
            id="availability-search-heading"
            style={{
              fontSize: '0.875rem',
              fontWeight: 800,
              color: '#294C3A',
              margin: '0 0 14px',
              letterSpacing: '-0.01em',
            }}
          >
            Check Room Availability &amp; Rates
          </h2>
          <form onSubmit={handleSearch}>
            <div className="search-form-grid">
              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#737873', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                  Check-In
                </label>
                <input
                  type="date"
                  min={getTodayString()}
                  value={checkIn}
                  onChange={(e) => {
                    setCheckIn(e.target.value);
                    if (new Date(checkOut) <= new Date(e.target.value)) {
                      const next = new Date(e.target.value);
                      next.setDate(next.getDate() + 1);
                      setCheckOut(next.toISOString().split('T')[0] as string);
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.875rem',
                    boxSizing: 'border-box',
                    fontWeight: 600,
                    color: '#292D2B',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#737873', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                  Check-Out
                </label>
                <input
                  type="date"
                  min={checkIn || getTodayString()}
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.875rem',
                    boxSizing: 'border-box',
                    fontWeight: 600,
                    color: '#292D2B',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#737873', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                  Guests
                </label>
                <select
                  value={guestCount}
                  onChange={(e) => setGuestCount(parseInt(e.target.value, 10))}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.875rem',
                    backgroundColor: '#FFFFFF',
                    fontWeight: 600,
                    color: '#292D2B',
                    boxSizing: 'border-box',
                  }}
                >
                  {[1, 2, 3, 4, 5, 6, 8].map((num) => (
                    <option key={num} value={num}>
                      {num} {num === 1 ? 'Adult Guest' : 'Adult Guests'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#737873', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                  Rooms
                </label>
                <select
                  value={roomCount}
                  onChange={(e) => setRoomCount(parseInt(e.target.value, 10))}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.875rem',
                    backgroundColor: '#FFFFFF',
                    fontWeight: 600,
                    color: '#292D2B',
                    boxSizing: 'border-box',
                  }}
                >
                  {[1, 2, 3, 4, 5].map((num) => (
                    <option key={num} value={num}>
                      {num} {num === 1 ? 'Room' : 'Rooms'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={searchLoading}
                  style={{
                    width: '100%',
                    padding: '11px 20px',
                    backgroundColor: '#294C3A', // Deep Forest Green
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '0.875rem',
                    cursor: searchLoading ? 'not-allowed' : 'pointer',
                    transition: 'background-color 0.15s ease',
                  }}
                  onMouseOver={(e) => {
                    if (!searchLoading) e.currentTarget.style.backgroundColor = '#1f3a2c';
                  }}
                  onMouseOut={(e) => {
                    if (!searchLoading) e.currentTarget.style.backgroundColor = '#294C3A';
                  }}
                >
                  {searchLoading ? 'Searching...' : 'Search Available Rooms'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* MAIN CONTAINER */}
      <section id="rooms-suites" aria-labelledby="rooms-section-heading" style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 20px' }}>
        {promoClaimNotice && (
          <div
            style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              color: '#166534',
              padding: '11px 16px',
              borderRadius: '8px',
              marginBottom: '18px',
              fontSize: '0.875rem',
              fontWeight: 600,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <span>✓ {promoClaimNotice}</span>
            <button
              type="button"
              onClick={() => setPromoClaimNotice(null)}
              style={{ background: 'transparent', border: 'none', color: '#166534', fontWeight: 700, cursor: 'pointer', fontSize: '1rem' }}
            >
              ×
            </button>
          </div>
        )}

        {error && <ErrorMessage message={error} onDismiss={() => setError(null)} />}

        {loading ? (
          <LoadingSpinner message="Loading hotel accommodations..." />
        ) : searchResults !== null ? (
          /* SEARCH RESULTS: AGODA-STYLE EXPANDED LISTING */
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 id="rooms-section-heading" style={{ fontSize: '1.375rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.02em' }}>
                  Available Rooms ({searchResults.length})
                </h2>
                <p style={{ color: '#737873', fontSize: '0.8125rem', margin: '4px 0 0' }}>
                  {checkIn} to {checkOut} · {nights} night(s) · {guestCount} guest(s) · {roomCount} room(s)
                </p>
              </div>
              <button
                onClick={() => setSearchResults(null)}
                style={{
                  padding: '7px 14px',
                  backgroundColor: '#FFFFFF',
                  color: '#737873',
                  border: '1px solid #E7E6E0',
                  borderRadius: '6px',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.backgroundColor = '#F8F7F3';
                  e.currentTarget.style.color = '#292D2B';
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.backgroundColor = '#FFFFFF';
                  e.currentTarget.style.color = '#737873';
                }}
              >
                Clear Search & View All Rooms
              </button>
            </div>

            {searchResults.length === 0 ? (
              <EmptyState
                title="No Available Rooms for Selected Dates"
                description="All rooms accommodating your party are fully reserved for the requested dates. Please choose alternate dates or fewer rooms."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {searchResults.map((item, index) => {
                  const roomImgSrc = item.roomType.imageUrl || defaultRoomImage;
                  return (
                  <div
                    key={item.roomType._id}
                    className="room-card-responsive"
                  >
                    {/* Left: Real Room Photo */}
                    <div className="room-card-photo-col">
                      <img
                        src={roomImgSrc}
                        srcSet={buildUnsplashSrcSet(roomImgSrc, [400, 800])}
                        sizes="(max-width: 960px) 100vw, 320px"
                        alt={`${item.roomType.name} accommodation for up to ${item.roomType.capacity} ${item.roomType.capacity === 1 ? 'guest' : 'guests'}`}
                        loading={index < 2 ? 'eager' : 'lazy'}
                        decoding="async"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          top: '10px',
                          left: '10px',
                          backgroundColor: '#294C3A', // Deep Forest Green
                          color: '#FFFFFF',
                          fontSize: '0.6875rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '4px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        Instant Confirmation
                      </span>
                    </div>

                    {/* Center: Details & Amenities */}
                    <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '6px' }}>
                          <h3 style={{ fontSize: '1.1875rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.02em' }}>
                            {item.roomType.name}
                          </h3>
                          {(() => {
                            const sum = ratingSummary[item.roomType._id];
                            return (
                              <button
                                type="button"
                                onClick={() => setReviewsModalRoom(item.roomType)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '3px 8px',
                                  borderRadius: '999px',
                                  backgroundColor: '#F8F7F3',
                                  border: '1px solid #E7E6E0',
                                  color: '#292D2B',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap',
                                  flexShrink: 0,
                                }}
                                title="View guest reviews"
                              >
                                <span style={{ color: '#B18A52' }}>★</span>
                                {sum && sum.reviewCount > 0 ? (
                                  <>
                                    <span>{sum.averageRating.toFixed(1)}</span>
                                    <span style={{ color: '#737873', fontWeight: 500 }}>({sum.reviewCount})</span>
                                  </>
                                ) : (
                                  <span style={{ color: '#737873', fontWeight: 600 }}>New</span>
                                )}
                              </button>
                            );
                          })()}
                        </div>
                        <p style={{ color: '#737873', fontSize: '0.875rem', lineHeight: 1.5, margin: '0 0 12px' }}>
                          {item.roomType.description}
                        </p>

                        <div style={{ fontSize: '0.8125rem', color: '#78866B', fontWeight: 600, marginBottom: '12px' }}>
                          Capacity: Up to {item.roomType.capacity} Guests
                        </div>

                        {/* Facilities Pills */}
                        {item.roomType.facilities && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {item.roomType.facilities.map((fac, idx) => (
                              <span
                                key={idx}
                                style={{
                                  backgroundColor: '#F8F7F3',
                                  color: '#737873',
                                  border: '1px solid #E7E6E0',
                                  fontSize: '0.75rem',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  fontWeight: 500,
                                }}
                              >
                                {fac}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div style={{ marginTop: '12px' }}>
                        {item.availableCount <= 3 ? (
                          <span style={{ color: '#b91c1c', fontSize: '0.75rem', fontWeight: 700 }}>
                            Only {item.availableCount} room(s) left at this rate!
                          </span>
                        ) : (
                          <span style={{ color: '#294C3A', fontSize: '0.75rem', fontWeight: 600 }}>
                            ✓ Eligible for cancellation prior to check-in
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Pricing Box & Action */}
                    <div className="room-card-pricing-col">
                      <div className="pricing-row-mobile">
                        <div>
                          <span style={{ fontSize: '0.6875rem', color: '#737873', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em' }}>
                            Price per night
                          </span>
                          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#292D2B', marginTop: '2px' }}>
                            ${item.pricePerNight}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.8125rem', color: '#B18A52', fontWeight: 700 }}>
                            ${item.totalAmount} total
                          </div>
                          <div style={{ fontSize: '0.6875rem', color: '#737873' }}>
                            for {item.nights} night(s)
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleOpenBooking(item.roomType, item.availableCount)}
                        style={{
                          width: '100%',
                          padding: '11px',
                          backgroundColor: '#294C3A', // Deep Forest Green
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: '6px',
                          fontWeight: 700,
                          fontSize: '0.875rem',
                          cursor: 'pointer',
                          transition: 'background-color 0.15s ease',
                        }}
                        onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#1f3a2c')}
                        onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#294C3A')}
                      >
                        Reserve Suite
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ALL ROOMS CATALOG VIEW */
          <div>
            <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 id="rooms-section-heading" style={{ fontSize: '1.5rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.025em' }}>
                  Accommodations & Luxury Suites
                </h2>
                <p style={{ color: '#737873', fontSize: '0.875rem', marginTop: '4px' }}>
                  Select your travel dates in the search bar above to lock in real-time availability and guaranteed rates.
                </p>
              </div>
              <a
                href="#booking-faq"
                onClick={(e) => handleLenisAnchorClick(e, '#booking-faq')}
                style={{
                  color: '#294C3A',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  textDecoration: 'underline',
                  textUnderlineOffset: '3px',
                }}
              >
                Booking Rules &amp; FAQ ↓
              </a>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '24px' }}>
              {allRooms.map((room, index) => {
                const roomImgSrc = room.imageUrl || defaultRoomImage;
                return (
                <div
                  key={room._id}
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    border: '1px solid #E7E6E0',
                    overflow: 'hidden',
                    boxShadow: '0 2px 4px rgba(41, 45, 43, 0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div style={{ height: '210px', position: 'relative', overflow: 'hidden' }}>
                    <img
                      src={roomImgSrc}
                      srcSet={buildUnsplashSrcSet(roomImgSrc, [400, 800])}
                      sizes="(max-width: 768px) 100vw, (max-width: 1120px) 50vw, 380px"
                      alt={`${room.name} accommodation for up to ${room.capacity} ${room.capacity === 1 ? 'guest' : 'guests'}`}
                      loading={index < 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '10px',
                        right: '10px',
                        backgroundColor: 'rgba(41, 45, 43, 0.85)',
                        color: '#FFFFFF',
                        padding: '4px 10px',
                        borderRadius: '4px',
                        fontSize: '0.8125rem',
                        fontWeight: 700,
                      }}
                    >
                      <span style={{ color: '#B18A52', fontWeight: 800 }}>${room.pricePerNight}</span>{' '}
                      <span style={{ fontSize: '0.6875rem', fontWeight: 400, color: '#E7E6E0' }}>/ night</span>
                    </div>
                  </div>

                  <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '6px' }}>
                        <h3 style={{ fontSize: '1.1875rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.02em' }}>
                          {room.name}
                        </h3>
                        {(() => {
                          const sum = ratingSummary[room._id];
                          return (
                            <button
                              type="button"
                              onClick={() => setReviewsModalRoom(room)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 8px',
                                borderRadius: '999px',
                                backgroundColor: '#F8F7F3',
                                border: '1px solid #E7E6E0',
                                color: '#292D2B',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                flexShrink: 0,
                              }}
                              title="View guest reviews"
                            >
                              <span style={{ color: '#B18A52' }}>★</span>
                              {sum && sum.reviewCount > 0 ? (
                                <>
                                  <span>{sum.averageRating.toFixed(1)}</span>
                                  <span style={{ color: '#737873', fontWeight: 500 }}>({sum.reviewCount})</span>
                                </>
                              ) : (
                                <span style={{ color: '#737873', fontWeight: 600 }}>New</span>
                              )}
                            </button>
                          );
                        })()}
                      </div>
                      <p style={{ color: '#737873', fontSize: '0.875rem', lineHeight: 1.5, margin: '0 0 12px' }}>
                        {room.description}
                      </p>
                      <div style={{ fontSize: '0.8125rem', color: '#78866B', fontWeight: 600, marginBottom: '14px' }}>
                        Capacity: Up to {room.capacity} Guests · {room.totalInventory} Units Total
                      </div>

                      {room.facilities && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
                          {room.facilities.map((fac, idx) => (
                            <span
                              key={idx}
                              style={{
                                backgroundColor: '#F8F7F3',
                                color: '#737873',
                                border: '1px solid #E7E6E0',
                                fontSize: '0.75rem',
                                padding: '2px 8px',
                                borderRadius: '4px',
                              }}
                            >
                              {fac}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => handleSearch()}
                      style={{
                        width: '100%',
                        padding: '10px',
                        backgroundColor: '#294C3A', // Deep Forest Green
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '6px',
                        fontWeight: 700,
                        fontSize: '0.875rem',
                        cursor: 'pointer',
                        transition: 'background-color 0.15s ease',
                      }}
                      onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#1f3a2c')}
                      onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#294C3A')}
                    >
                      Check Availability & Book
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* CRAWLABLE BOOKING INFORMATION & FAQ SECTION (GSAP + LENIS + MOTION) */}
      <section
        id="booking-faq"
        aria-labelledby="booking-faq-heading"
        style={{
          maxWidth: '1200px',
          margin: '48px auto 0',
          padding: '0 20px',
        }}
      >
        <div
          className="faq-split-layout"
          style={{
            background: 'linear-gradient(135deg, #FFFFFF 0%, #fcfbf8 100%)',
            borderRadius: '14px',
            border: '1px solid #E7E6E0',
            boxShadow: '0 10px 30px -8px rgba(41, 76, 58, 0.08)',
            padding: '34px 30px',
          }}
        >
          {/* Left Sticky Column: Editorial Concierge Guide */}
          <div className="faq-sticky-aside faq-gsap-aside">
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: '999px',
                backgroundColor: '#faf5ed',
                border: '1px solid #e8dbc5',
                color: '#B18A52',
                fontSize: '0.6875rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginBottom: '12px',
              }}
            >
              ★ Concierge &amp; Booking Guide
            </span>
            <h2
              id="booking-faq-heading"
              style={{
                fontSize: '1.5rem',
                fontWeight: 800,
                color: '#292D2B',
                margin: 0,
                lineHeight: 1.24,
                letterSpacing: '-0.025em',
              }}
            >
              Booking Information &amp; Frequently Asked Questions
            </h2>
            <p style={{ color: '#737873', fontSize: '0.875rem', lineHeight: 1.65, marginTop: '10px', marginBottom: '18px' }}>
              Explore instant room availability checks, confirmation codes, occupancy rules, facilities, and cancellation policies.
            </p>

            {/* Key Policy Highlights */}
            <div
              style={{
                display: 'grid',
                gap: '8px',
                padding: '14px 16px',
                borderRadius: '10px',
                backgroundColor: '#F8F7F3',
                border: '1px solid #E7E6E0',
                marginBottom: '18px',
                fontSize: '0.8125rem',
                color: '#292D2B',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#737873' }}>Stay Duration</span>
                <strong style={{ color: '#294C3A' }}>1 – 30 Nights</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#737873' }}>Booking Reference</span>
                <strong style={{ color: '#294C3A' }}>Instant MM-YYYY</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#737873' }}>Active Categories</span>
                <strong style={{ color: '#294C3A' }}>{allRooms.length > 0 ? allRooms.length : 4} Room Types</strong>
              </div>
            </div>

            {/* Lenis Smooth Scroll Links + Expand/Collapse Control */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <a
                href="#check-availability"
                onClick={(e) => handleLenisAnchorClick(e, '#check-availability')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '7px 12px',
                  borderRadius: '7px',
                  backgroundColor: '#f0f4f1',
                  border: '1px solid #d0ded5',
                  color: '#294C3A',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                ↑ Availability
              </a>
              <a
                href="#rooms-suites"
                onClick={(e) => handleLenisAnchorClick(e, '#rooms-suites')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '7px 12px',
                  borderRadius: '7px',
                  backgroundColor: '#F8F7F3',
                  border: '1px solid #E7E6E0',
                  color: '#292D2B',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                ↑ Rooms
              </a>
              <button
                type="button"
                onClick={toggleAllFaqs}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '7px 12px',
                  borderRadius: '7px',
                  backgroundColor: '#faf5ed',
                  border: '1px solid #e8dbc5',
                  color: '#9c7642',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {openFaqSet.size === 7 ? 'Collapse All' : 'Expand All (7)'}
              </button>
            </div>
          </div>

          {/* Right Column: Motion Animated 7-Item Vertical Accordion */}
          <div className="faq-accordion-list">
            {[
              {
                num: '01',
                question: 'How can guests check room availability & rates?',
                answer:
                  'Select a check-in date (today or later), a check-out date after check-in, the number of guests, and the number of rooms in the availability search bar, then click Search Available Rooms to view real-time room inventory and USD ($) stay totals.',
              },
              {
                num: '02',
                question: 'How do guests book a room and when is it confirmed?',
                answer:
                  'Visitors can browse rooms and search dates without an account. Selecting Reserve Suite opens the reservation form where you choose room count, guest count, optional special requests, and eligible promo codes. Signing in with a registered account is required before submitting; reservations are confirmed immediately once server-side availability and capacity checks pass, with a unique reservation code (MM-YYYY format) shown in My Reservations.',
              },
              {
                num: '03',
                question: 'What is the minimum and maximum booking duration?',
                answer:
                  'Reservations through the online booking system support stays from a minimum of 1 night up to a maximum of 30 nights per reservation.',
              },
              {
                num: '04',
                question: 'How many guests can stay in each room type?',
                answer: `Total permitted occupancy equals each room type's maximum guest capacity multiplied by the number of rooms booked.${
                  allRooms.length > 0
                    ? ` Current active room capacities: ${allRooms
                        .map((r) => `${r.name} (up to ${r.capacity} ${r.capacity === 1 ? 'guest' : 'guests'})`)
                        .join('; ')}.`
                    : ''
                }`,
              },
              {
                num: '05',
                question: 'What facilities are available in each room?',
                answer: `In-room facilities vary by accommodation category and are listed in full on every room card above.${
                  allRooms.length > 0
                    ? ` ${allRooms
                        .map((r) =>
                          r.facilities && r.facilities.length > 0
                            ? `${r.name}: ${r.facilities.join(', ')}`
                            : `${r.name}: listed on room card`
                        )
                        .join(' · ')}.`
                    : ''
                }`,
              },
              {
                num: '06',
                question: 'Can guests cancel or modify an existing reservation?',
                answer:
                  'Signed-in guests can cancel their own Pending or Confirmed reservations from My Reservations unless the reservation is already Cancelled, Checked-in, or Checked-out, which releases the reserved room inventory. Modifying dates or room counts directly on an existing booking is not currently supported—to update your stay, cancel an eligible booking and create a new reservation.',
              },
              {
                num: '07',
                question: 'How do payments, refunds, and promotional offers work?',
                answer:
                  'Online card payment processing and automated refund transactions are not currently supported in this booking portal; stay totals are calculated in USD ($) and stored on your confirmation record. Signed-in guests can view active offers via the Offers button in the navigation bar or enter an eligible Promo or VIP Code inside the reservation modal before confirming, validated against stay rules such as minimum nights, minimum subtotal, validity window, and redemption limits.',
              },
            ].map((item, idx) => {
              const isOpen = openFaqSet.has(idx);
              const panelId = `faq-answer-${idx + 1}`;
              return (
                <motion.div
                  key={item.num}
                  className="faq-accordion-item faq-gsap-item"
                  data-open={isOpen ? 'true' : 'false'}
                  whileHover={{ y: -1 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                >
                  {/* Animated Emerald-Gold Active Accent Bar */}
                  <motion.span
                    aria-hidden="true"
                    initial={false}
                    animate={{
                      scaleY: isOpen ? 1 : 0,
                      opacity: isOpen ? 1 : 0,
                    }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: '10px',
                      bottom: '10px',
                      width: '4px',
                      borderRadius: '0 4px 4px 0',
                      background: 'linear-gradient(180deg, #294C3A 0%, #B18A52 100%)',
                      transformOrigin: 'top center',
                    }}
                  />

                  <button
                    type="button"
                    className="faq-accordion-trigger"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleFaqItem(idx)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                      <span
                        aria-hidden="true"
                        style={{
                          minWidth: '28px',
                          height: '28px',
                          borderRadius: '7px',
                          backgroundColor: isOpen ? '#294C3A' : '#f0f4f1',
                          color: isOpen ? '#FFFFFF' : '#294C3A',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          transition: 'background-color 0.2s ease, color 0.2s ease',
                        }}
                      >
                        {item.num}
                      </span>
                      <h3
                        style={{
                          fontSize: '0.95rem',
                          fontWeight: 700,
                          color: '#292D2B',
                          margin: 0,
                          lineHeight: 1.4,
                        }}
                      >
                        {item.question}
                      </h3>
                    </div>

                    <motion.span
                      className="faq-accordion-chevron"
                      aria-hidden="true"
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </motion.span>
                  </button>

                  {/* Smooth Height + Opacity Reveal (always kept in DOM for SEO crawlability) */}
                  <motion.div
                    id={panelId}
                    initial={false}
                    animate={{
                      height: isOpen ? 'auto' : 0,
                      opacity: isOpen ? 1 : 0,
                    }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    onAnimationComplete={() => ScrollTrigger.refresh()}
                    style={{ overflow: 'hidden' }}
                  >
                    <p className="faq-accordion-body">
                      {item.answer}
                    </p>
                  </motion.div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* AGODA-STYLE BOOKING DRAWER / MODAL */}
      <BookingModal
        room={selectedRoom}
        checkIn={checkIn}
        checkOut={checkOut}
        nights={nights}
        availableCount={selectedAvailableCount}
        initialRoomCount={roomCount}
        initialGuestCount={guestCount}
        initialPromoCode={selectedPromoCode}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleBookingSuccess}
      />

      {/* OPEN RATINGS & GUEST REVIEWS MODAL */}
      <RoomReviewsModal
        room={reviewsModalRoom}
        isOpen={Boolean(reviewsModalRoom)}
        onClose={() => setReviewsModalRoom(null)}
      />
    </main>
  );
};

export default RoomDiscoveryPage;
