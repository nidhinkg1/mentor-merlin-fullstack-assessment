import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { PromoCodeItem } from '../../types/index.js';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.js';
import { useSmoothScroll } from '../../context/SmoothScrollContext.js';

interface PromoOfferModalProps {
  promos: PromoCodeItem[];
  isOpen: boolean;
  guestName?: string;
  onClaim: (code: string) => void;
  onClose: () => void;
}

export const PromoOfferModal: React.FC<PromoOfferModalProps> = ({
  promos,
  isOpen,
  guestName,
  onClaim,
  onClose,
}) => {
  const { stopScroll, startScroll } = useSmoothScroll();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setActiveIndex(0);
    }
  }, [isOpen, promos.length]);

  useEffect(() => {
    if (!isOpen) return;
    stopScroll();
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
      startScroll();
    };
  }, [isOpen, onClose, stopScroll, startScroll]);

  const currentPromo = promos[activeIndex] || promos[0];

  return (
    <AnimatePresence>
      {isOpen && currentPromo && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(18, 28, 24, 0.72)',
            backdropFilter: 'blur(4px)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          {/* Poster Card */}
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, y: 22, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            style={{
              width: '100%',
              maxWidth: '410px',
              maxHeight: '92vh',
              overflowY: 'auto',
              borderRadius: '14px',
              backgroundColor: '#154736',
              color: '#FFFFFF',
              border: '4px solid #f0cba8',
              boxShadow: '0 26px 60px rgba(0, 0, 0, 0.42)',
              position: 'relative',
              textAlign: 'center',
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            }}
          >
            {/* Subtle Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close festive offer modal"
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                width: '28px',
                height: '28px',
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.28)',
                backgroundColor: 'rgba(0,0,0,0.2)',
                color: '#FFFFFF',
                fontSize: '1rem',
                lineHeight: 1,
                cursor: 'pointer',
                zIndex: 4,
              }}
            >
              ×
            </button>

            {/* Top Brand Header */}
            <div style={{ padding: '18px 20px 12px', borderBottom: '1px solid rgba(240, 203, 168, 0.45)' }}>
              <div
                style={{
                  fontSize: '0.875rem',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ color: '#f0cba8' }}>✦</span>
                <span>Mentor Merlin</span>
              </div>
            </div>

            {/* Hero Discount Area with Decorative Ornaments */}
            <div style={{ padding: '22px 24px 10px', position: 'relative', overflow: 'hidden' }}>
              {/* Minimalist Floating Ornaments (Left & Right) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 360 220"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  pointerEvents: 'none',
                  opacity: 0.92,
                }}
              >
                <defs>
                  <radialGradient id="baubleGrad" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="65%" stopColor="#d5ddd8" />
                    <stop offset="100%" stopColor="#9aa8a0" />
                  </radialGradient>
                </defs>
                {/* Left hanging ornament sphere */}
                <circle cx="42" cy="108" r="14" fill="url(#baubleGrad)" opacity="0.9" />
                <rect x="39" y="91" width="6" height="4" rx="1" fill="#d4b37f" />
                {/* Right cane/accent */}
                <path
                  d="M312 88 C312 72, 330 72, 330 86 L325 112"
                  fill="none"
                  stroke="#e3eae6"
                  strokeWidth="6"
                  strokeLinecap="round"
                  opacity="0.88"
                />
                {/* Lower-right ornament sphere */}
                <circle cx="318" cy="158" r="13" fill="url(#baubleGrad)" opacity="0.88" />
                <rect x="315" y="142" width="6" height="4" rx="1" fill="#d4b37f" />
                {/* Lower-left cane */}
                <path
                  d="M44 198 C44 182, 62 182, 62 196 L57 216"
                  fill="none"
                  stroke="#e3eae6"
                  strokeWidth="6"
                  strokeLinecap="round"
                  opacity="0.82"
                />
              </svg>

              {/* Star + Greeting */}
              <div style={{ position: 'relative', zIndex: 2 }}>
                <div style={{ fontSize: '1.1rem', color: '#f3ede2', marginBottom: '6px' }}>★</div>
                <p style={{ margin: '0 0 12px', fontSize: '0.8125rem', color: '#e5ece8', lineHeight: 1.45 }}>
                  {guestName ? `Welcome, ${guestName.split(' ')[0]}! ` : ''}
                  {currentPromo.description || 'Celebrate the season with an exclusive hotel stay offer!'}
                </p>

                {/* Giant Serif Offer Headline */}
                <div
                  style={{
                    fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif',
                    fontSize: '3.15rem',
                    fontWeight: 700,
                    letterSpacing: '-0.02em',
                    lineHeight: 1,
                    color: '#FFFFFF',
                    margin: '4px 0 8px',
                  }}
                >
                  {currentPromo.discountType === 'percentage'
                    ? `-${currentPromo.discountValue}% OFF`
                    : `-$${currentPromo.discountValue} OFF`}
                </div>

                <div
                  style={{
                    fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif',
                    fontSize: '0.95rem',
                    fontWeight: 700,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: '#FFFFFF',
                    marginBottom: '22px',
                  }}
                >
                  {currentPromo.minNights > 1
                    ? `STAYS OF ${currentPromo.minNights}+ NIGHTS`
                    : 'ALL LUXURY ROOMS & SUITES'}
                </div>

                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: '#dce5df',
                    marginBottom: '6px',
                  }}
                >
                  APPLY CODE
                </div>

                <div style={{ marginBottom: '8px' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif',
                      fontSize: '2rem',
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      color: '#FFFFFF',
                      borderBottom: '2px solid #FFFFFF',
                      paddingBottom: '3px',
                      lineHeight: 1.05,
                    }}
                  >
                    {currentPromo.code}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: '#dce5df',
                    marginBottom: '12px',
                  }}
                >
                  AT CHECKOUT
                </div>

                <div style={{ fontSize: '0.72rem', fontStyle: 'italic', color: '#cfe0d6' }}>
                  {currentPromo.validUntil
                    ? `Offer valid until ${new Date(currentPromo.validUntil).toLocaleDateString()}`
                    : currentPromo.minSubtotal > 0
                    ? `Valid on stays $${currentPromo.minSubtotal}+`
                    : 'Limited-time member privilege'}
                </div>
              </div>
            </div>

            {/* Minimalist Pine & Podium Vector Backdrop Scene */}
            <div style={{ width: '100%', lineHeight: 0, marginTop: '4px', overflow: 'hidden' }}>
              <svg viewBox="0 0 400 72" width="100%" height="66" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="stageFloor" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1b5944" />
                    <stop offset="100%" stopColor="#267357" />
                  </linearGradient>
                </defs>
                <rect x="0" y="32" width="400" height="40" fill="url(#stageFloor)" />
                {/* Left trees */}
                <polygon points="82,66 96,30 110,66" fill="#0f392b" />
                <polygon points="104,66 116,38 128,66" fill="#174d3b" />
                {/* Right featured tree + star */}
                <polygon points="246,66 268,14 290,66" fill="#0f392b" />
                <polygon points="251,48 268,14 285,48" fill="#1a5642" />
                <circle cx="268" cy="12" r="3" fill="#d4b37f" />
                <polygon points="292,66 306,36 320,66" fill="#144836" />
                <polygon points="316,66 327,44 338,66" fill="#0f392b" />
                {/* Center luxury podium + house silhouette */}
                <path d="M150 64 L150 42 L166 28 L182 42 L182 64 Z" fill="none" stroke="#c89f65" strokeWidth="2.2" />
                <path d="M157 64 L157 48 L166 40 L175 48 L175 64 Z" fill="none" stroke="#c89f65" strokeWidth="1.6" />
                <ellipse cx="226" cy="57" rx="46" ry="8" fill="#2e7c5f" />
                <rect x="180" y="57" width="92" height="9" fill="#19553f" />
                <ellipse cx="226" cy="66" rx="46" ry="6" fill="#124030" />
                {/* Gold & emerald ornaments */}
                <circle cx="70" cy="62" r="3.5" fill="#c89f65" />
                <circle cx="128" cy="60" r="3" fill="#2e7c5f" />
                <circle cx="305" cy="62" r="3.5" fill="#c89f65" />
              </svg>
            </div>

            {/* Full-Width Coral CTA Bar (Exact Reference Style) */}
            <button
              type="button"
              onClick={() => onClaim(currentPromo.code)}
              style={{
                width: '100%',
                padding: '15px 20px',
                backgroundColor: '#e57367',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: 0,
                fontSize: '0.875rem',
                fontWeight: 800,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                cursor: 'pointer',
                transition: 'background-color 0.15s ease',
              }}
              onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#d76256')}
              onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#e57367')}
            >
              GET YOUR OFFER ({currentPromo.code})
            </button>

            {/* Switcher Tabs if Multiple Active Promos Exist + Footer */}
            <div style={{ padding: '14px 18px 18px', backgroundColor: '#133e30' }}>
              {promos.length > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                  {promos.map((p, idx) => {
                    const selected = idx === activeIndex;
                    return (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '999px',
                          border: selected ? '1px solid #f0cba8' : '1px solid rgba(255,255,255,0.22)',
                          backgroundColor: selected ? '#f0cba8' : 'rgba(255,255,255,0.08)',
                          color: selected ? '#133e30' : '#FFFFFF',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          cursor: 'pointer',
                        }}
                      >
                        {p.code}
                      </button>
                    );
                  })}
                </div>
              )}

              <div style={{ fontSize: '0.6875rem', color: '#b8cec2', lineHeight: 1.5 }}>
                Click above to copy & auto-apply <strong style={{ color: '#FFFFFF' }}>{currentPromo.code}</strong> at checkout.
                <br />
                Mentor Merlin Luxury Hotel & Resort
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const PROMO_SEEN_STORAGE_KEY = 'mm_promo_modal_seen_v1';
const PROMO_DOT_CACHE_KEY = 'mm_promo_dot_visible_v1';
const GUEST_PROMO_ROUTES = new Set(['/', '/rooms', '/my-reservations', '/messages']);

const hasSeenPromoModal = (): boolean => {
  try {
    return localStorage.getItem(PROMO_SEEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

const markPromoModalSeen = (): void => {
  try {
    localStorage.setItem(PROMO_SEEN_STORAGE_KEY, '1');
  } catch {
    // Ignore storage write errors in restricted browsing modes
  }
};

/**
 * Shows PromoOfferModal automatically ONE time for guests (and public visitors
 * on guest pages), never for staff/admin/housekeeper accounts. Once closed by
 * the guest, emits a notification dot state for the Navbar "Offers" pill.
 */
export const GuestPromoWatcher: React.FC = () => {
  const { user, isLoading } = useAuth();
  const { pathname } = useLocation();
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [readyToOpen, setReadyToOpen] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hasSeen, setHasSeen] = useState<boolean>(() => hasSeenPromoModal());

  const isGuestEligible = !isLoading && (!user || user.role === 'guest');
  const isGuestRoute = GUEST_PROMO_ROUTES.has(pathname);

  const loadPromos = useCallback(async () => {
    try {
      const res = await api.get<{ success: boolean; data: PromoCodeItem[] }>('/promos/active');
      const data = res.data || [];
      setPromos(data);
      return data;
    } catch {
      return [];
    }
  }, []);

  // Only load promos and schedule the single auto-open for guests (never staff/admin/housekeeper)
  useEffect(() => {
    if (isLoading) return undefined;

    if (!isGuestEligible) {
      setIsOpen(false);
      setReadyToOpen(false);
      setPromos([]);
      return undefined;
    }

    let active = true;
    void loadPromos();

    if (hasSeenPromoModal()) {
      setHasSeen(true);
      setReadyToOpen(false);
      return () => {
        active = false;
      };
    }

    const timerId = window.setTimeout(() => {
      if (active) setReadyToOpen(true);
    }, 800);

    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [isLoading, isGuestEligible, loadPromos]);

  // Auto-open exactly once on guest routes, deferring if another modal is active
  useEffect(() => {
    if (!readyToOpen || !isGuestEligible || !isGuestRoute || promos.length === 0) {
      return undefined;
    }

    const tryOpen = () => {
      if (hasSeenPromoModal()) {
        setHasSeen(true);
        setReadyToOpen(false);
        return true;
      }
      if (document.querySelector('[data-active-modal="true"]')) return false;
      markPromoModalSeen();
      setHasSeen(true);
      setIsOpen(true);
      setReadyToOpen(false);
      return true;
    };

    if (tryOpen()) return undefined;

    const retryId = window.setInterval(() => {
      if (tryOpen()) window.clearInterval(retryId);
    }, 600);
    return () => window.clearInterval(retryId);
  }, [readyToOpen, isGuestEligible, isGuestRoute, promos.length]);

  // Keep Navbar "Offers" notification dot synchronized after guest closes modal
  useEffect(() => {
    const showDot = isGuestEligible && promos.length > 0 && hasSeen && !isOpen;
    try {
      sessionStorage.setItem(PROMO_DOT_CACHE_KEY, showDot ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new CustomEvent('mm:promo-dot-state', { detail: { showDot } }));
  }, [isGuestEligible, promos.length, hasSeen, isOpen]);

  // Allow instant on-demand trigger from Navbar "Offers" button for guests only
  useEffect(() => {
    const handleManualOpen = () => {
      if (!isGuestEligible) return;
      void loadPromos().then((loaded) => {
        if (loaded.length > 0) setIsOpen(true);
      });
    };
    window.addEventListener('mm:open-promo-modal', handleManualOpen);
    return () => window.removeEventListener('mm:open-promo-modal', handleManualOpen);
  }, [isGuestEligible, loadPromos]);

  const handleClose = useCallback(() => {
    markPromoModalSeen();
    setHasSeen(true);
    setReadyToOpen(false);
    setIsOpen(false);
  }, []);

  const handleClaim = useCallback((code: string) => {
    markPromoModalSeen();
    setHasSeen(true);
    setReadyToOpen(false);
    sessionStorage.setItem('mm_claimed_promo_code', code);
    window.dispatchEvent(new CustomEvent('mm:promo-claimed', { detail: code }));
    void navigator.clipboard?.writeText(code).catch(() => undefined);
    setIsOpen(false);
  }, []);

  if (!isGuestEligible) {
    return null;
  }

  return (
    <PromoOfferModal
      promos={promos}
      isOpen={isOpen}
      guestName={user?.name}
      onClaim={handleClaim}
      onClose={handleClose}
    />
  );
};
