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

// 21x21 realistic deterministic QR matrix for dummy "Scan to install" preview
const DUMMY_QR_ROWS = [
  '111111101011011111111',
  '100000100101001000001',
  '101110101110101011101',
  '101110100011001011101',
  '101110101100101011101',
  '100000101010001000001',
  '111111101010101111111',
  '000000001101100000000',
  '101101110010110110101',
  '010010001101001001010',
  '111010110110111011011',
  '001101001001000100100',
  '101011101110111101011',
  '000000001010001010001',
  '111111101101101011101',
  '100000100011000010010',
  '101110101101111101101',
  '101110101010010010011',
  '101110100110101110100',
  '100000101101000101011',
  '111111101011110110101',
];

const formatPromoHeadline = (promo?: PromoCodeItem, fallback?: string) => {
  if (!promo) return fallback || 'Up to 17% off';
  return promo.discountType === 'percentage'
    ? `Up to ${promo.discountValue}% off`
    : `Save $${promo.discountValue} off`;
};

export const PromoOfferModal: React.FC<PromoOfferModalProps> = ({
  promos,
  isOpen,
  onClaim,
  onClose,
}) => {
  const { stopScroll, startScroll } = useSmoothScroll();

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

  const primaryPromo = promos[0];
  const secondaryPromo = promos[1];
  const tertiaryPromo = promos[2];

  const couponRows = [
    {
      key: 'hotel',
      label: primaryPromo ? `Hotel Discount Coupon · ${primaryPromo.code}` : 'Hotel Discount Coupon',
      value: formatPromoHeadline(primaryPromo, 'Up to 17% off'),
      promoCode: primaryPromo?.code,
      cardBg: '#fdeceb',
      iconBg: '#fcd8d5',
      iconColor: '#e04843',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v5h3a2 2 0 0 1 2 2v9h-4v-3h-2v3H4zm3-13v2h2V8H7zm4 0v2h2V8h-2zm-4 4v2h2v-2H7zm4 0v2h2v-2h-2zm-4 4v2h2v-2H7zm4 0v2h2v-2h-2zm5-3v2h2v-2h-2zm0 4v2h2v-2h-2z" />
        </svg>
      ),
    },
    {
      key: 'flights',
      label: secondaryPromo ? `Member Stay Coupon · ${secondaryPromo.code}` : 'Flights Discount Coupon',
      value: formatPromoHeadline(secondaryPromo, 'Up to 7% off'),
      promoCode: secondaryPromo?.code,
      cardBg: '#f3edfe',
      iconBg: '#ebe0fe',
      iconColor: '#9333ea',
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
        </svg>
      ),
    },
    {
      key: 'activities',
      label: tertiaryPromo ? `Resort Offer Coupon · ${tertiaryPromo.code}` : 'Activities Discount Coupon',
      value: formatPromoHeadline(tertiaryPromo, 'Up to 20% off'),
      promoCode: tertiaryPromo?.code,
      cardBg: '#fdf7e2',
      iconBg: '#faefc6',
      iconColor: '#eab308',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="11" r="7" />
          <circle cx="12" cy="11" r="2" />
          <path d="M12 4v5M12 13v5M5 11h5M14 11h5M7.2 6.2l3.4 3.4M13.4 12.4l3.4 3.4M16.8 6.2l-3.4 3.4M10.6 12.4l-3.4 3.4M8 21l4-8 4 8" />
        </svg>
      ),
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && primaryPromo && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.58)',
            backdropFilter: 'blur(3px)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '56px 16px 20px',
            overflowY: 'auto',
          }}
        >
          {/* Main White Card */}
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            style={{
              width: '100%',
              maxWidth: '580px',
              borderRadius: '24px',
              backgroundColor: '#FFFFFF',
              color: '#111827',
              boxShadow: '0 24px 64px rgba(15, 23, 42, 0.28)',
              position: 'relative',
              overflow: 'visible',
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            }}
          >
            {/* Floating Open Treasure Case with Gold Glow, Coins & % Ticket */}
            <div className="promo-modal-treasure" aria-hidden="true">
              <svg width="144" height="114" viewBox="0 0 160 126" fill="none">
                <defs>
                  <radialGradient id="chestGlow" cx="50%" cy="48%" r="50%">
                    <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.98" />
                    <stop offset="45%" stopColor="#fde047" stopOpacity="0.72" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="lidLeather" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#c25924" />
                    <stop offset="100%" stopColor="#8c3610" />
                  </linearGradient>
                  <linearGradient id="baseLeather" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#d96b27" />
                    <stop offset="100%" stopColor="#9a3c12" />
                  </linearGradient>
                  <linearGradient id="couponGold" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fef08a" />
                    <stop offset="45%" stopColor="#facc15" />
                    <stop offset="100%" stopColor="#d97706" />
                  </linearGradient>
                  <linearGradient id="coinGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fef08a" />
                    <stop offset="100%" stopColor="#eab308" />
                  </linearGradient>
                </defs>

                {/* Soft shadow under chest */}
                <ellipse cx="80" cy="112" rx="44" ry="8" fill="rgba(15, 23, 42, 0.22)" />

                {/* Radiant golden beam glow */}
                <circle cx="80" cy="54" r="52" fill="url(#chestGlow)" />

                {/* Open Chest Top Lid */}
                <path
                  d="M66 14 C69 10, 74 10, 78 11 L126 24 C131 26, 132 31, 130 37 L118 68 L54 49 L66 14 Z"
                  fill="url(#lidLeather)"
                  stroke="#7c2d12"
                  strokeWidth="1.5"
                />
                <path
                  d="M68 18 L124 34 L115 62 L59 45 Z"
                  fill="#451a03"
                  opacity="0.55"
                />
                {/* Brass strap highlights on lid */}
                <rect x="85" y="13" width="6" height="10" rx="2" transform="rotate(15 85 13)" fill="#fbbf24" />
                <rect x="110" y="20" width="6" height="10" rx="2" transform="rotate(15 110 20)" fill="#fbbf24" />

                {/* Inside chest golden cavity */}
                <polygon points="40,74 62,48 118,64 96,90" fill="#78350f" />
                <ellipse cx="78" cy="68" rx="28" ry="11" fill="#fde047" opacity="0.88" />

                {/* Floating Gold % Coupon Ticket */}
                <g transform="rotate(-12 78 52)">
                  <rect x="44" y="34" width="70" height="38" rx="6" fill="url(#couponGold)" stroke="#b45309" strokeWidth="1.4" />
                  {/* Perforation notches */}
                  <circle cx="94" cy="34" r="4" fill="#fef08a" opacity="0.65" />
                  <circle cx="94" cy="72" r="4" fill="#fef08a" opacity="0.65" />
                  <line x1="94" y1="40" x2="94" y2="66" stroke="#b45309" strokeWidth="1.8" strokeDasharray="3 3" opacity="0.55" />
                  {/* Bold % symbol */}
                  <circle cx="62" cy="46" r="5" fill="none" stroke="#92400e" strokeWidth="3.2" />
                  <circle cx="78" cy="60" r="5" fill="none" stroke="#92400e" strokeWidth="3.2" />
                  <line x1="78" y1="43" x2="62" y2="63" stroke="#92400e" strokeWidth="3.4" strokeLinecap="round" />
                </g>

                {/* Front Base of Chest */}
                <polygon points="36,74 96,91 96,112 36,94" fill="url(#baseLeather)" stroke="#7c2d12" strokeWidth="1.4" />
                <polygon points="96,91 120,66 120,86 96,112" fill="#7c2d12" />
                <line x1="36" y1="74" x2="96" y2="91" stroke="#fbbf24" strokeWidth="2.4" />
                <line x1="96" y1="91" x2="120" y2="66" stroke="#f59e0b" strokeWidth="2.2" />
                {/* Front brass lock clasp */}
                <rect x="62" y="80" width="9" height="10" rx="2" transform="rotate(16 62 80)" fill="#fde047" stroke="#92400e" strokeWidth="1" />

                {/* Floating Gold Coins */}
                <g>
                  <circle cx="28" cy="42" r="9.5" fill="url(#coinGrad)" stroke="#b45309" strokeWidth="1.3" />
                  <text x="28" y="46" textAnchor="middle" fontSize="11" fontWeight="800" fill="#92400e">$</text>
                </g>
                <g>
                  <circle cx="104" cy="14" r="9" fill="url(#coinGrad)" stroke="#b45309" strokeWidth="1.3" />
                  <text x="104" y="18" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#92400e">$</text>
                </g>
                <g>
                  <circle cx="96" cy="96" r="8.5" fill="url(#coinGrad)" stroke="#b45309" strokeWidth="1.3" />
                  <text x="96" y="100" textAnchor="middle" fontSize="10" fontWeight="800" fill="#92400e">$</text>
                </g>

                {/* Sparkle Stars */}
                <path d="M52 16 L54 22 L60 24 L54 26 L52 32 L50 26 L44 24 L50 22 Z" fill="#fde047" />
                <path d="M126 52 L127.5 56 L131.5 57.5 L127.5 59 L126 63 L124.5 59 L120.5 57.5 L124.5 56 Z" fill="#fef08a" />
                <circle cx="42" cy="64" r="2.2" fill="#fef08a" />
              </svg>
            </div>

            {/* Subtle Translucent Floating Close Button (Top Right Corner) */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close offers modal"
              style={{
                position: 'absolute',
                top: '-9px',
                right: '-9px',
                width: '28px',
                height: '28px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: 'rgba(209, 213, 219, 0.92)',
                color: '#FFFFFF',
                fontSize: '1.05rem',
                fontWeight: 600,
                lineHeight: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.2)',
                zIndex: 4,
              }}
            >
              ×
            </button>

            {/* 2-Column Body: Deals on Left + Scan to Install Card on Right */}
            <div className="promo-modal-grid">
              {/* Left Column: Title + 3 Pastel Coupon Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <h2
                  style={{
                    margin: '0 0 18px',
                    textAlign: 'center',
                    fontSize: '1.25rem',
                    fontWeight: 600,
                    lineHeight: 1.32,
                    color: '#1f2937',
                    letterSpacing: '-0.015em',
                  }}
                >
                  Unlock exclusive deals, only
                  <br />
                  in the Mentor Merlin app!
                </h2>

                <div style={{ display: 'grid', gap: '11px' }}>
                  {couponRows.map((row) => {
                    const interactiveCode = row.promoCode;
                    return (
                      <button
                        key={row.key}
                        type="button"
                        onClick={() => interactiveCode && onClaim(interactiveCode)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          backgroundColor: row.cardBg,
                          border: 'none',
                          borderRadius: '10px',
                          padding: '9px 12px',
                          textAlign: 'left',
                          cursor: interactiveCode ? 'pointer' : 'default',
                          transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                        }}
                        onMouseOver={(e) => {
                          if (interactiveCode) {
                            e.currentTarget.style.transform = 'translateY(-1px)';
                            e.currentTarget.style.boxShadow = '0 4px 10px rgba(15, 23, 42, 0.08)';
                          }
                        }}
                        onMouseOut={(e) => {
                          e.currentTarget.style.transform = 'translateY(0)';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                      >
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '8px',
                            backgroundColor: row.iconBg,
                            color: row.iconColor,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {row.icon}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 500,
                              color: '#4b5563',
                              lineHeight: 1.3,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {row.label}
                          </div>
                          <div
                            style={{
                              fontSize: '0.975rem',
                              fontWeight: 700,
                              color: '#111827',
                              lineHeight: 1.3,
                              marginTop: '1px',
                            }}
                          >
                            {row.value}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Dummy Scan to Install Panel */}
              <div
                className="promo-modal-qr-panel"
                style={{
                  backgroundColor: '#eff4fb',
                  borderRadius: '14px',
                  padding: '18px 16px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <div
                  style={{
                    fontSize: '1.05rem',
                    fontWeight: 500,
                    color: '#1f2937',
                    marginBottom: '12px',
                    textAlign: 'center',
                  }}
                >
                  Scan to install
                </div>

                {/* White QR Frame */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    padding: '9px',
                    borderRadius: '4px',
                    boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
                    marginBottom: '12px',
                    lineHeight: 0,
                  }}
                >
                  <svg
                    width="114"
                    height="114"
                    viewBox="0 0 21 21"
                    shapeRendering="crispEdges"
                    aria-label="App install QR preview"
                  >
                    <rect width="21" height="21" fill="#FFFFFF" />
                    {DUMMY_QR_ROWS.map((rowStr, y) =>
                      rowStr.split('').map((cell, x) =>
                        cell === '1' ? (
                          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#000000" />
                        ) : null
                      )
                    )}
                  </svg>
                </div>

                {/* Dummy Store Badges */}
                <div style={{ display: 'grid', gap: '7px', width: '132px' }}>
                  {/* App Store Badge (Visual Preview Only) */}
                  <div
                    aria-label="Download on the App Store (preview)"
                    style={{
                      backgroundColor: '#000000',
                      color: '#FFFFFF',
                      borderRadius: '6px',
                      padding: '5px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      userSelect: 'none',
                    }}
                  >
                    <svg width="17" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.08-.52 2.72-1.3z" />
                    </svg>
                    <div style={{ lineHeight: 1.05 }}>
                      <div style={{ fontSize: '0.52rem', fontWeight: 500, letterSpacing: '0.01em' }}>
                        Download on the
                      </div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, letterSpacing: '-0.01em' }}>
                        App Store
                      </div>
                    </div>
                  </div>

                  {/* Google Play Badge (Visual Preview Only) */}
                  <div
                    aria-label="Get it on Google Play (preview)"
                    style={{
                      backgroundColor: '#000000',
                      color: '#FFFFFF',
                      borderRadius: '6px',
                      padding: '5px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      userSelect: 'none',
                    }}
                  >
                    <svg width="17" height="19" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#34A853" d="M3.6 2.3L14 12.7 3.6 21.7c-.4-.3-.6-.8-.6-1.4V3.7c0-.6.2-1.1.6-1.4z" />
                      <path fill="#4285F4" d="M17.8 9.9L14 12.7 3.6 2.3c.4-.3 1-.3 1.7.1l12.5 7.5z" />
                      <path fill="#FBBC04" d="M20.6 11.5c.8.5.8 1.5 0 2l-2.8 1.7-3.8-2.5 3.8-2.8 2.8 1.6z" />
                      <path fill="#EA4335" d="M14 12.7l3.8 2.5-12.5 7.4c-.7.4-1.3.4-1.7.1L14 12.7z" />
                    </svg>
                    <div style={{ lineHeight: 1.05 }}>
                      <div style={{ fontSize: '0.5rem', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                        GET IT ON
                      </div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, letterSpacing: '-0.01em' }}>
                        Google Play
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const PROMO_SEEN_TOKEN_KEY = 'mm_guest_promo_seen_token_v2';
const PROMO_DOT_CACHE_KEY = 'mm_promo_dot_visible_v2';
const GUEST_PROMO_ROUTES = new Set(['/', '/rooms', '/my-reservations', '/messages']);

const hasSeenPromoForToken = (token: string | null): boolean => {
  if (!token) return false;
  try {
    return localStorage.getItem(PROMO_SEEN_TOKEN_KEY) === token;
  } catch {
    return false;
  }
};

const markPromoSeenForToken = (token: string | null): void => {
  if (!token) return;
  try {
    localStorage.setItem(PROMO_SEEN_TOKEN_KEY, token);
  } catch {
    // Ignore storage write errors in restricted browsing modes
  }
};

const clearPromoSeenToken = (): void => {
  try {
    localStorage.removeItem(PROMO_SEEN_TOKEN_KEY);
    sessionStorage.removeItem(PROMO_DOT_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
};

/**
 * Shows PromoOfferModal automatically ONE time after a successful guest login
 * (never before login, and never for staff/admin/housekeeper accounts).
 * Stays closed across route changes/refreshes for that login and emits a
 * notification dot state for the Navbar "Offers" pill after closing.
 */
export const GuestPromoWatcher: React.FC = () => {
  const { user, token, isLoading } = useAuth();
  const { pathname } = useLocation();
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [readyToOpen, setReadyToOpen] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hasSeen, setHasSeen] = useState<boolean>(() => hasSeenPromoForToken(token));

  const isGuestEligible = !isLoading && Boolean(user && token && user.role === 'guest');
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

  // Only load promos and schedule the single auto-open after a guest logs in
  useEffect(() => {
    if (isLoading) return undefined;

    if (!user || !token) {
      clearPromoSeenToken();
      setHasSeen(false);
      setIsOpen(false);
      setReadyToOpen(false);
      setPromos([]);
      return undefined;
    }

    if (user.role !== 'guest') {
      setIsOpen(false);
      setReadyToOpen(false);
      setPromos([]);
      return undefined;
    }

    let active = true;
    void loadPromos();

    if (hasSeenPromoForToken(token)) {
      setHasSeen(true);
      setReadyToOpen(false);
      return () => {
        active = false;
      };
    }

    setHasSeen(false);
    const timerId = window.setTimeout(() => {
      if (active) setReadyToOpen(true);
    }, 800);

    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [isLoading, user, token, loadPromos]);

  // Auto-open once after guest login on guest routes, deferring if another modal is active
  useEffect(() => {
    if (!readyToOpen || !isGuestEligible || !isGuestRoute || promos.length === 0 || !token) {
      return undefined;
    }

    const tryOpen = () => {
      if (hasSeenPromoForToken(token)) {
        setHasSeen(true);
        setReadyToOpen(false);
        return true;
      }
      if (document.querySelector('[data-active-modal="true"]')) return false;
      markPromoSeenForToken(token);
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
  }, [readyToOpen, isGuestEligible, isGuestRoute, promos.length, token]);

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

  // Allow instant on-demand trigger from Navbar "Offers" button for logged-in guests only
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
    markPromoSeenForToken(token);
    setHasSeen(true);
    setReadyToOpen(false);
    setIsOpen(false);
  }, [token]);

  const handleClaim = useCallback((code: string) => {
    markPromoSeenForToken(token);
    setHasSeen(true);
    setReadyToOpen(false);
    sessionStorage.setItem('mm_claimed_promo_code', code);
    window.dispatchEvent(new CustomEvent('mm:promo-claimed', { detail: code }));
    void navigator.clipboard?.writeText(code).catch(() => undefined);
    setIsOpen(false);
  }, [token]);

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
