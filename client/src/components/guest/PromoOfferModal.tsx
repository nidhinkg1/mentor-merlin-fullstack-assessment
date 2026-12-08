import React, { useEffect, useState } from 'react';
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

  return (
    <AnimatePresence>
      {isOpen && promos.length > 0 && (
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
            backgroundColor: 'rgba(41, 45, 43, 0.72)',
            backdropFilter: 'blur(4px)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              maxWidth: '520px',
              width: '100%',
              maxHeight: '90vh',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.24)',
              border: '1px solid #E7E6E0',
            }}
          >
            {/* Agoda-Inspired Deep Forest Green & Gold Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, #294C3A 0%, #1f3a2c 65%, #2f5743 100%)',
                color: '#FFFFFF',
                padding: '22px 24px 20px',
                position: 'relative',
              }}
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Close offers modal"
                style={{
                  position: 'absolute',
                  top: '14px',
                  right: '14px',
                  width: '30px',
                  height: '30px',
                  borderRadius: '999px',
                  border: '1px solid rgba(255,255,255,0.28)',
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  color: '#FFFFFF',
                  fontSize: '1.1rem',
                  lineHeight: 1,
                  cursor: 'pointer',
                }}
              >
                ×
              </button>

              <span
                style={{
                  display: 'inline-block',
                  backgroundColor: '#B18A52',
                  color: '#FFFFFF',
                  fontSize: '0.6875rem',
                  fontWeight: 800,
                  padding: '3px 10px',
                  borderRadius: '999px',
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  marginBottom: '10px',
                }}
              >
                ★ Member Deal Unlocked
              </span>

              <h2 style={{ margin: 0, fontSize: '1.375rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#FFFFFF' }}>
                {guestName ? `Welcome back, ${guestName.split(' ')[0]}!` : 'Exclusive Stay Coupons Inside'}
              </h2>
              <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: '#E7E6E0', lineHeight: 1.5 }}>
                Claim a limited-time coupon below to pre-apply instant savings on your room reservation.
              </p>
            </div>

            {/* Perforated Coupon Ticket List */}
            <div
              style={{
                padding: '18px 20px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                backgroundColor: '#F8F7F3',
              }}
            >
              {promos.map((promo) => (
                <div
                  key={promo._id}
                  style={{
                    display: 'flex',
                    alignItems: 'stretch',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #e8dbc5',
                    overflow: 'hidden',
                    boxShadow: '0 2px 6px rgba(41, 45, 43, 0.05)',
                  }}
                >
                  {/* Left Ticket Stub */}
                  <div
                    style={{
                      width: '108px',
                      flexShrink: 0,
                      background: 'linear-gradient(180deg, #faf5ed 0%, #f3e7d3 100%)',
                      borderRight: '2px dashed #d8c29d',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '12px 8px',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#294C3A', lineHeight: 1.1 }}>
                      {promo.discountType === 'percentage' ? `${promo.discountValue}%` : `$${promo.discountValue}`}
                    </div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#B18A52', textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: '2px' }}>
                      OFF STAY
                    </div>
                  </div>

                  {/* Right Coupon Details & Claim Button */}
                  <div
                    style={{
                      flex: 1,
                      padding: '12px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ minWidth: '160px', flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            fontSize: '0.9rem',
                            color: '#294C3A',
                            backgroundColor: '#f0f4f1',
                            padding: '2px 8px',
                            borderRadius: '4px',
                          }}
                        >
                          {promo.code}
                        </span>
                        {promo.minNights > 1 && (
                          <span style={{ fontSize: '0.7rem', color: '#737873', fontWeight: 600 }}>
                            Min {promo.minNights} nights
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: '#292D2B', fontWeight: 600, marginTop: '5px', lineHeight: 1.35 }}>
                        {promo.description || 'Special seasonal accommodation discount'}
                      </div>
                      {promo.validUntil && (
                        <div style={{ fontSize: '0.7rem', color: '#737873', marginTop: '3px' }}>
                          Valid until {new Date(promo.validUntil).toLocaleDateString()}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onClaim(promo.code)}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: '#294C3A',
                        color: '#FFFFFF',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Claim & Apply
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div
              style={{
                padding: '12px 20px',
                backgroundColor: '#FFFFFF',
                borderTop: '1px solid #E7E6E0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <span style={{ fontSize: '0.75rem', color: '#737873' }}>
                Selected coupons auto-fill inside checkout.
              </span>
              <button
                type="button"
                onClick={onClose}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#737873',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: '4px 8px',
                }}
              >
                Maybe Later
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Triggers the Agoda-style PromoOfferModal 55 seconds after a user logs in
 * (or reloads while authenticated), resetting cleanly on every fresh login.
 */
export const GuestPromoWatcher: React.FC = () => {
  const { user, token } = useAuth();
  const { pathname } = useLocation();
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [timerElapsed, setTimerElapsed] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // Reset & restart 55s timer every time a user logs in (new token) or mounts
  useEffect(() => {
    setIsOpen(false);
    setTimerElapsed(false);

    if (!user || !token) return undefined;

    let active = true;
    void api
      .get<{ success: boolean; data: PromoCodeItem[] }>('/promos/active')
      .then((res) => {
        if (active) setPromos(res.data || []);
      })
      .catch(() => {
        // Non-blocking
      });

    const timerId = window.setTimeout(() => {
      if (active) setTimerElapsed(true);
    }, 55000);

    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [user?.id, token]);

  // Open on guest routes (or Home / RoomDiscovery) once timer elapses
  useEffect(() => {
    if (!timerElapsed || !user || promos.length === 0) return;
    const isEligibleRoute = user.role === 'guest' || pathname === '/' || pathname === '/rooms';
    if (isEligibleRoute) {
      setIsOpen(true);
      setTimerElapsed(false);
    }
  }, [timerElapsed, user, promos.length, pathname]);

  const handleClaim = (code: string) => {
    sessionStorage.setItem('mm_claimed_promo_code', code);
    window.dispatchEvent(new CustomEvent('mm:promo-claimed', { detail: code }));
    void navigator.clipboard?.writeText(code).catch(() => undefined);
    setIsOpen(false);
  };

  return (
    <PromoOfferModal
      promos={promos}
      isOpen={isOpen}
      guestName={user?.name}
      onClaim={handleClaim}
      onClose={() => setIsOpen(false)}
    />
  );
};
