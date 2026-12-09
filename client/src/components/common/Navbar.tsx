import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { useSocket } from '../../context/SocketContext.js';
import {
  disablePushNotifications,
  enablePushNotifications,
  getCurrentPushSubscription,
  isPushSupported,
} from '../../utils/pushNotifications.js';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const { unreadMessages } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [pushSupported] = useState(() => isPushSupported());
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [showOfferDot, setShowOfferDot] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('mm_promo_dot_visible_v1') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleOfferDotState = (event: Event) => {
      const customEvent = event as CustomEvent<{ showDot?: boolean }>;
      setShowOfferDot(Boolean(customEvent.detail?.showDot));
    };
    window.addEventListener('mm:promo-dot-state', handleOfferDotState);
    return () => window.removeEventListener('mm:promo-dot-state', handleOfferDotState);
  }, []);

  useEffect(() => {
    let active = true;
    const checkSubscription = async () => {
      if (!user || !pushSupported) {
        if (active) setPushEnabled(false);
        return;
      }
      try {
        const sub = await getCurrentPushSubscription();
        if (active) {
          setPushEnabled(Boolean(sub));
        }
      } catch {
        if (active) setPushEnabled(false);
      }
    };
    void checkSubscription();
    return () => {
      active = false;
    };
  }, [user, pushSupported]);

  const handleTogglePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    setPushStatusMsg(null);
    try {
      if (pushEnabled) {
        await disablePushNotifications();
        setPushEnabled(false);
      } else {
        await enablePushNotifications();
        setPushEnabled(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update push notifications';
      setPushStatusMsg(msg);
      window.alert(msg);
    } finally {
      setPushBusy(false);
    }
  };

  const handleLogout = () => {
    setIsMobileOpen(false);
    logout();
    navigate('/login');
  };

  const isActive = (path: string) => location.pathname === path;
  const closeMobile = () => setIsMobileOpen(false);

  return (
    <header
      style={{
        backgroundColor: '#FFFFFF',
        color: '#292D2B',
        borderBottom: '1px solid #E7E6E0',
        boxShadow: '0 1px 3px rgba(41, 45, 43, 0.03)',
        position: 'sticky',
        top: 0,
        zIndex: 50,
      }}
    >
      <div
        style={{
          maxWidth: '1360px',
          margin: '0 auto',
          padding: '0 20px',
          height: '66px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '32px' }}>
          {/* Brand Name */}
          <Link
            to={
              user?.role === 'admin'
                ? '/admin/dashboard'
                : user?.role === 'staff'
                ? '/staff/dashboard'
                : user?.role === 'housekeeper'
                ? '/housekeeping'
                : '/'
            }
            onClick={closeMobile}
            style={{
              textDecoration: 'none',
              color: '#292D2B',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <span
              style={{
                fontWeight: 800,
                fontSize: '1.25rem',
                letterSpacing: '-0.03em',
                lineHeight: 1.15,
                color: '#294C3A',
              }}
            >
              Mentor Merlin
            </span>
            <span
              style={{
                fontSize: '0.6875rem',
                color: '#B18A52',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                fontWeight: 700,
              }}
            >
              Luxury Hotel & Resort
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="navbar-desktop-nav">
            {(!user || user.role === 'guest') && (
              <Link
                to="/"
                style={{
                  color: isActive('/') ? '#294C3A' : '#737873',
                  backgroundColor: isActive('/') ? '#f0f4f1' : 'transparent',
                  textDecoration: 'none',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  padding: '7px 14px',
                  borderRadius: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                Explore Stays
              </Link>
            )}

            {(!user || user.role === 'guest') && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('mm:open-promo-modal'))}
                aria-label={showOfferDot ? 'Offers available — view active promo codes' : 'View offers'}
                title={showOfferDot ? 'Active promo offers available — click to view' : 'View offers & promo codes'}
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  color: '#B18A52',
                  backgroundColor: '#faf5ed',
                  border: '1px solid #e8dbc5',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  padding: '6px 12px',
                  borderRadius: '999px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>★ Offers</span>
                {showOfferDot && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: '-3px',
                      right: '-3px',
                      width: '10px',
                      height: '10px',
                      borderRadius: '999px',
                      backgroundColor: '#e57367',
                      border: '2px solid #FFFFFF',
                      boxShadow: '0 0 0 2px rgba(229, 115, 103, 0.25)',
                    }}
                  />
                )}
              </button>
            )}

            {user && user.role === 'guest' && (
              <Link
                to="/my-reservations"
                style={{
                  color: isActive('/my-reservations') ? '#294C3A' : '#737873',
                  backgroundColor: isActive('/my-reservations') ? '#f0f4f1' : 'transparent',
                  textDecoration: 'none',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  padding: '7px 14px',
                  borderRadius: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                My Bookings
              </Link>
            )}

            {user && user.role === 'housekeeper' && (
              <Link
                to="/housekeeping"
                style={{
                  color: '#0f5257',
                  backgroundColor: isActive('/housekeeping') ? '#eef6f8' : '#f4fafb',
                  border: '1px solid #c3dfe4',
                  textDecoration: 'none',
                  fontSize: '0.875rem',
                  fontWeight: 700,
                  padding: '6px 14px',
                  borderRadius: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                Housekeeping Portal
              </Link>
            )}

            {user && (user.role === 'staff' || user.role === 'admin') && (
              <Link
                to="/staff/dashboard"
                style={{
                  color: '#294C3A',
                  backgroundColor: user.role === 'staff' || isActive('/staff/dashboard') ? '#f0f4f1' : 'transparent',
                  border: '1px solid',
                  borderColor: user.role === 'staff' || isActive('/staff/dashboard') ? '#c8d8ce' : 'transparent',
                  textDecoration: 'none',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  padding: '6px 14px',
                  borderRadius: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                Front Desk Operations
              </Link>
            )}

            {user && user.role === 'admin' && (
              <Link
                to="/admin/dashboard"
                style={{
                  color: '#B18A52',
                  backgroundColor: isActive('/admin/dashboard') ? '#faf5ed' : 'transparent',
                  border: '1px solid',
                  borderColor: isActive('/admin/dashboard') ? '#ebdcc5' : 'transparent',
                  textDecoration: 'none',
                  fontSize: '0.875rem',
                  fontWeight: 700,
                  padding: '6px 14px',
                  borderRadius: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                Administration Console
              </Link>
            )}

            {user && user.role !== 'housekeeper' && (
              <Link
                to="/messages"
                style={{
                  color: isActive('/messages') ? '#294C3A' : '#737873',
                  backgroundColor: isActive('/messages') ? '#f0f4f1' : 'transparent',
                  textDecoration: 'none',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  padding: '7px 14px',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>Messages</span>
                {unreadMessages > 0 && (
                  <span
                    style={{
                      backgroundColor: '#294C3A',
                      color: '#FFFFFF',
                      borderRadius: '999px',
                      fontSize: '0.6875rem',
                      fontWeight: 700,
                      padding: '1px 6px',
                      lineHeight: 1.4,
                    }}
                  >
                    {unreadMessages}
                  </span>
                )}
              </Link>
            )}
          </nav>
        </div>

        {/* Desktop Right Section */}
        <div className="navbar-desktop-auth">
          <div
            style={{
              fontSize: '0.8125rem',
              color: '#737873',
              fontWeight: 600,
              borderRight: '1px solid #E7E6E0',
              paddingRight: '16px',
            }}
          >
            USD ($)
          </div>

          {user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {pushSupported && (
                <button
                  type="button"
                  onClick={handleTogglePush}
                  disabled={pushBusy}
                  title={pushStatusMsg || (pushEnabled ? 'Click to disable browser push notifications' : 'Click to enable browser push notifications')}
                  style={{
                    backgroundColor: pushEnabled ? '#f0f4f1' : '#FFFFFF',
                    color: pushEnabled ? '#294C3A' : '#737873',
                    border: `1px solid ${pushEnabled ? '#c8d8ce' : '#E7E6E0'}`,
                    padding: '6px 11px',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: pushBusy ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span aria-hidden="true">{pushEnabled ? '🔔' : '🔕'}</span>
                  <span>{pushBusy ? 'Working...' : pushEnabled ? 'Alerts On' : 'Enable Alerts'}</span>
                </button>
              )}
              <div style={{ textAlign: 'right', fontSize: '0.8125rem' }}>
                <div style={{ fontWeight: 700, color: '#292D2B' }}>{user.name}</div>
                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      backgroundColor:
                        user.role === 'admin'
                          ? '#faf5ed'
                          : user.role === 'staff'
                          ? '#f0f4f1'
                          : user.role === 'housekeeper'
                          ? '#eef6f8'
                          : '#f4f6f2',
                      color:
                        user.role === 'admin'
                          ? '#B18A52'
                          : user.role === 'staff'
                          ? '#294C3A'
                          : user.role === 'housekeeper'
                          ? '#0f5257'
                          : '#78866B',
                      border: `1px solid ${
                        user.role === 'admin'
                          ? '#ebdcc5'
                          : user.role === 'staff'
                          ? '#c8d8ce'
                          : user.role === 'housekeeper'
                          ? '#c3dfe4'
                          : '#d9e0d4'
                      }`,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      fontSize: '0.625rem',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {user.role}
                  </span>
                </div>
              </div>
              <button
                onClick={handleLogout}
                style={{
                  backgroundColor: '#FFFFFF',
                  color: '#737873',
                  border: '1px solid #E7E6E0',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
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
                Sign Out
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <Link
                to="/login"
                style={{
                  color: '#292D2B',
                  textDecoration: 'none',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  transition: 'all 0.15s ease',
                }}
              >
                Sign In
              </Link>
              <Link
                to="/register"
                style={{
                  backgroundColor: '#294C3A',
                  color: '#FFFFFF',
                  textDecoration: 'none',
                  padding: '8px 18px',
                  borderRadius: '6px',
                  fontSize: '0.875rem',
                  fontWeight: 700,
                  transition: 'background-color 0.15s ease',
                }}
              >
                Register
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Hamburger Button */}
        <button
          className="navbar-mobile-toggle"
          onClick={() => setIsMobileOpen(!isMobileOpen)}
          aria-label="Toggle Navigation"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            {isMobileOpen ? (
              <>
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </>
            ) : (
              <>
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </>
            )}
          </svg>
        </button>
      </div>

      {/* Mobile Drawer Overlay */}
      <div
        className={`mobile-drawer-overlay ${isMobileOpen ? 'open' : ''}`}
        onClick={closeMobile}
      />

      {/* Mobile Slide-Out Drawer */}
      <div className={`mobile-drawer ${isMobileOpen ? 'open' : ''}`} data-lenis-prevent>
        {/* Drawer Header */}
        <div
          style={{
            padding: '20px',
            borderBottom: '1px solid #E7E6E0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#F8F7F3',
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.125rem', color: '#294C3A' }}>
              Mentor Merlin
            </div>
            <div style={{ fontSize: '0.625rem', color: '#B18A52', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              Luxury Hotel & Resort
            </div>
          </div>
          <button
            onClick={closeMobile}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '1.25rem',
              color: '#737873',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            ✕
          </button>
        </div>

        {/* Drawer User Status */}
        {user ? (
          <div style={{ padding: '16px 20px', backgroundColor: '#FFFFFF', borderBottom: '1px solid #E7E6E0' }}>
            <div style={{ fontSize: '0.75rem', color: '#737873', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
              Signed In As
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: '#292D2B', marginTop: '2px' }}>
              {user.name}
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px' }}>
              <span
                style={{
                  display: 'inline-block',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  backgroundColor:
                    user.role === 'admin'
                      ? '#faf5ed'
                      : user.role === 'staff'
                      ? '#f0f4f1'
                      : user.role === 'housekeeper'
                      ? '#eef6f8'
                      : '#f4f6f2',
                  color:
                    user.role === 'admin'
                      ? '#B18A52'
                      : user.role === 'staff'
                      ? '#294C3A'
                      : user.role === 'housekeeper'
                      ? '#0f5257'
                      : '#78866B',
                  border: `1px solid ${
                    user.role === 'admin'
                      ? '#ebdcc5'
                      : user.role === 'staff'
                      ? '#c8d8ce'
                      : user.role === 'housekeeper'
                      ? '#c3dfe4'
                      : '#d9e0d4'
                  }`,
                }}
              >
                {user.role} Account
              </span>
              <span style={{ fontSize: '0.75rem', color: '#737873' }}>• USD ($)</span>
            </div>
          </div>
        ) : null}

        {/* Drawer Navigation Links */}
        <div style={{ padding: '16px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {(!user || user.role === 'guest') && (
            <Link
              to="/"
              onClick={closeMobile}
              style={{
                display: 'block',
                padding: '12px 14px',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.9375rem',
                color: isActive('/') ? '#294C3A' : '#292D2B',
                backgroundColor: isActive('/') ? '#f0f4f1' : 'transparent',
              }}
            >
              Explore Stays
            </Link>
          )}

          {(!user || user.role === 'guest') && (
            <button
              type="button"
              onClick={() => {
                closeMobile();
                window.dispatchEvent(new CustomEvent('mm:open-promo-modal'));
              }}
              aria-label={showOfferDot ? 'Offers & Promo Codes available — view active offers' : 'Offers & Promo Codes'}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'left',
                padding: '12px 14px',
                borderRadius: '6px',
                border: '1px solid #e8dbc5',
                backgroundColor: '#faf5ed',
                fontWeight: 700,
                fontSize: '0.9375rem',
                color: '#B18A52',
                cursor: 'pointer',
              }}
            >
              <span>★ Offers & Promo Codes</span>
              {showOfferDot && (
                <span
                  aria-hidden="true"
                  style={{
                    width: '10px',
                    height: '10px',
                    borderRadius: '999px',
                    backgroundColor: '#e57367',
                    boxShadow: '0 0 0 3px rgba(229, 115, 103, 0.22)',
                    flexShrink: 0,
                  }}
                />
              )}
            </button>
          )}

          {user && user.role === 'guest' && (
            <Link
              to="/my-reservations"
              onClick={closeMobile}
              style={{
                display: 'block',
                padding: '12px 14px',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.9375rem',
                color: isActive('/my-reservations') ? '#294C3A' : '#292D2B',
                backgroundColor: isActive('/my-reservations') ? '#f0f4f1' : 'transparent',
              }}
            >
              My Bookings
            </Link>
          )}

          {user && user.role === 'housekeeper' && (
            <Link
              to="/housekeeping"
              onClick={closeMobile}
              style={{
                display: 'block',
                padding: '12px 14px',
                borderRadius: '6px',
                fontWeight: 700,
                fontSize: '0.9375rem',
                color: '#0f5257',
                backgroundColor: isActive('/housekeeping') ? '#eef6f8' : 'transparent',
              }}
            >
              Housekeeping Portal
            </Link>
          )}

          {user && (user.role === 'staff' || user.role === 'admin') && (
            <Link
              to="/staff/dashboard"
              onClick={closeMobile}
              style={{
                display: 'block',
                padding: '12px 14px',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.9375rem',
                color: '#294C3A',
                backgroundColor: isActive('/staff/dashboard') ? '#f0f4f1' : 'transparent',
              }}
            >
              Front Desk Operations
            </Link>
          )}

          {user && user.role === 'admin' && (
            <Link
              to="/admin/dashboard"
              onClick={closeMobile}
              style={{
                display: 'block',
                padding: '12px 14px',
                borderRadius: '6px',
                fontWeight: 700,
                fontSize: '0.9375rem',
                color: '#B18A52',
                backgroundColor: isActive('/admin/dashboard') ? '#faf5ed' : 'transparent',
              }}
            >
              Administration Console
            </Link>
          )}

          {user && user.role !== 'housekeeper' && (
            <Link
              to="/messages"
              onClick={closeMobile}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 14px',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.9375rem',
                color: isActive('/messages') ? '#294C3A' : '#292D2B',
                backgroundColor: isActive('/messages') ? '#f0f4f1' : 'transparent',
              }}
            >
              <span>Messages</span>
              {unreadMessages > 0 && (
                <span
                  style={{
                    backgroundColor: '#294C3A',
                    color: '#FFFFFF',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '1px 8px',
                  }}
                >
                  {unreadMessages}
                </span>
              )}
            </Link>
          )}
        </div>

        {/* Drawer Bottom Actions */}
        <div style={{ padding: '16px 20px', borderTop: '1px solid #E7E6E0', backgroundColor: '#F8F7F3' }}>
          {user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {pushSupported && (
                <button
                  type="button"
                  onClick={handleTogglePush}
                  disabled={pushBusy}
                  style={{
                    width: '100%',
                    padding: '10px',
                    backgroundColor: pushEnabled ? '#f0f4f1' : '#FFFFFF',
                    color: pushEnabled ? '#294C3A' : '#292D2B',
                    border: `1px solid ${pushEnabled ? '#c8d8ce' : '#E7E6E0'}`,
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '0.8125rem',
                    cursor: pushBusy ? 'wait' : 'pointer',
                  }}
                >
                  {pushEnabled ? '🔔 Alerts On' : '🔕 Enable Alerts'}
                </button>
              )}
              <button
                onClick={handleLogout}
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: '#FFFFFF',
                  color: '#991b1b',
                  border: '1px solid #fecaca',
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                  cursor: 'pointer',
                }}
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <Link
                to="/login"
                onClick={closeMobile}
                style={{
                  display: 'block',
                  textAlign: 'center',
                  padding: '11px',
                  backgroundColor: '#FFFFFF',
                  color: '#292D2B',
                  border: '1px solid #E7E6E0',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                }}
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={closeMobile}
                style={{
                  display: 'block',
                  textAlign: 'center',
                  padding: '11px',
                  backgroundColor: '#294C3A',
                  color: '#FFFFFF',
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                }}
              >
                Register as Guest
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
