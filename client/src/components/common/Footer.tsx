import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const HIDDEN_FOOTER_PREFIXES = ['/staff', '/admin', '/housekeeping'];

interface SocialLinkItem {
  name: string;
  href: string;
  ariaLabel: string;
  icon: React.ReactNode;
}

const SOCIAL_LINKS: SocialLinkItem[] = [
  {
    name: 'WhatsApp',
    href: 'https://www.whatsapp.com/',
    ariaLabel: 'Mentor Merlin on WhatsApp (@mentormerlin)',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        <path d="M9.5 9.2c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.6 1.4c.1.3 0 .5-.1.7l-.4.5c.4.8 1.1 1.5 1.9 1.9l.5-.4c.2-.1.4-.2.7-.1l1.4.6c.3.1.4.3.4.5v.5c0 .3 0 .5-.4.7-.6.3-1.4.4-2.5-.1-1.3-.5-2.9-2.1-3.4-3.4-.5-1.1-.4-1.9-.1-2.5z" />
      </svg>
    ),
  },
  {
    name: 'Facebook',
    href: 'https://www.facebook.com/',
    ariaLabel: 'Mentor Merlin on Facebook (@mentormerlin)',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
      </svg>
    ),
  },
  {
    name: 'Instagram',
    href: 'https://www.instagram.com/',
    ariaLabel: 'Mentor Merlin on Instagram (@mentormerlin)',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    ),
  },
  {
    name: 'Twitter',
    href: 'https://twitter.com/',
    ariaLabel: 'Mentor Merlin on Twitter (@mentormerlin)',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
      </svg>
    ),
  },
];

export const Footer: React.FC = () => {
  const { pathname } = useLocation();

  if (HIDDEN_FOOTER_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }

  return (
    <footer
      style={{
        backgroundColor: '#294C3A',
        color: '#eef2ef',
        borderTop: '3px solid #B18A52',
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        marginTop: 'auto',
      }}
    >
      <div
        style={{
          maxWidth: '1360px',
          margin: '0 auto',
          padding: '44px 24px 28px',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '32px',
            marginBottom: '32px',
          }}
        >
          {/* Brand Summary */}
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.25rem', letterSpacing: '-0.03em', color: '#FFFFFF' }}>
              Mentor Merlin
            </div>
            <div
              style={{
                fontSize: '0.6875rem',
                fontWeight: 700,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: '#d9b988',
                marginTop: '2px',
                marginBottom: '12px',
              }}
            >
              Luxury Hotel &amp; Resort
            </div>
            <p style={{ fontSize: '0.8438rem', lineHeight: 1.65, color: '#cfe0d6', margin: 0, maxWidth: '300px' }}>
              Real-time room inventory, transparent nightly rates, and direct reservation confirmation.
            </p>
          </div>

          {/* Quick Navigation */}
          <nav aria-label="Footer navigation">
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: '#d9b988',
                marginBottom: '14px',
              }}
            >
              Guest Links
            </div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '9px' }}>
              <li>
                <Link to="/" style={{ fontSize: '0.875rem', color: '#eef2ef', fontWeight: 500 }}>
                  Explore Stays
                </Link>
              </li>
              <li>
                <Link to="/rooms" style={{ fontSize: '0.875rem', color: '#eef2ef', fontWeight: 500 }}>
                  Rooms &amp; Luxury Suites
                </Link>
              </li>
              <li>
                <Link to="/my-reservations" style={{ fontSize: '0.875rem', color: '#eef2ef', fontWeight: 500 }}>
                  My Bookings
                </Link>
              </li>
              <li>
                <Link to="/login" style={{ fontSize: '0.875rem', color: '#eef2ef', fontWeight: 500 }}>
                  Guest Sign In
                </Link>
              </li>
            </ul>
          </nav>

          {/* Dummy Location & Direct Handle */}
          <div>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: '#d9b988',
                marginBottom: '14px',
              }}
            >
              Location &amp; Contact
            </div>
            <div style={{ display: 'grid', gap: '10px', fontSize: '0.8438rem', color: '#cfe0d6', lineHeight: 1.55 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#d9b988"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ flexShrink: 0, marginTop: '3px' }}
                  aria-hidden="true"
                >
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>
                  108 Harborview Crescent, Coastal Bay
                  <br />
                  Emerald District, Demo Resort 00000
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#d9b988"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ flexShrink: 0 }}
                  aria-hidden="true"
                >
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
                <span>concierge@mentormerlin.demo</span>
              </div>
            </div>
          </div>

          {/* Social Links */}
          <div>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: '#d9b988',
                marginBottom: '14px',
              }}
            >
              Connect With Us
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
              {SOCIAL_LINKS.map((item) => (
                <a
                  key={item.name}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.ariaLabel}
                  title={item.name}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(217, 185, 136, 0.35)',
                    color: '#FFFFFF',
                    transition: 'background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease',
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.backgroundColor = '#B18A52';
                    e.currentTarget.style.borderColor = '#B18A52';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
                    e.currentTarget.style.borderColor = 'rgba(217, 185, 136, 0.35)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  {item.icon}
                </a>
              ))}
            </div>
            <div style={{ fontSize: '0.8125rem', color: '#cfe0d6', fontWeight: 600 }}>
              @mentormerlin
            </div>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div
          style={{
            borderTop: '1px solid rgba(255, 255, 255, 0.14)',
            paddingTop: '18px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.7813rem',
            color: '#b8cec2',
          }}
        >
          <div>
            &copy; {new Date().getFullYear()} Mentor Merlin Hotel &amp; Resort &middot; @mentormerlin. All rights reserved.
          </div>
          <div>
            Direct Reservations &amp; Guest Portal &middot; Sample Location Shown
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
