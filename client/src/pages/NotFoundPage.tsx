  import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => {
  return (
    <main
      style={{
        minHeight: 'calc(100vh - 66px)',
        backgroundColor: '#F8F7F3',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      }}
    >
      <section
        aria-labelledby="not-found-heading"
        style={{
          width: '100%',
          maxWidth: '560px',
          backgroundColor: '#FFFFFF',
          borderRadius: '10px',
          border: '1px solid #E7E6E0',
          boxShadow: '0 4px 16px rgba(41, 45, 43, 0.05)',
          padding: '44px 32px',
          textAlign: 'center',
        }}
      >
        <span
          style={{
            display: 'block',
            fontSize: '0.6875rem',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: '#B18A52',
            marginBottom: '10px',
          }}
        >
          Mentor Merlin Hotel &amp; Resort
        </span>

        <div
          aria-hidden="true"
          style={{
            fontSize: 'clamp(3.25rem, 8vw, 4.5rem)',
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: '-0.04em',
            color: '#294C3A',
            marginBottom: '12px',
          }}
        >
          404
        </div>

        <h1
          id="not-found-heading"
          style={{
            fontSize: '1.5rem',
            fontWeight: 800,
            color: '#292D2B',
            margin: '0 0 10px',
            letterSpacing: '-0.02em',
          }}
        >
          Page Not Found
        </h1>

        <p
          style={{
            color: '#737873',
            fontSize: '0.9375rem',
            lineHeight: 1.6,
            margin: '0 auto 28px',
            maxWidth: '420px',
          }}
        >
          The page you are looking for may have been moved, renamed, or does not exist.
        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            justifyContent: 'center',
          }}
        >
          <Link
            to="/"
            style={{
              padding: '10px 22px',
              backgroundColor: '#294C3A',
              color: '#FFFFFF',
              borderRadius: '6px',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '0.875rem',
            }}
          >
            Back to Home
          </Link>
          <Link
            to="/rooms"
            style={{
              padding: '10px 22px',
              backgroundColor: '#F8F7F3',
              color: '#292D2B',
              border: '1px solid #E7E6E0',
              borderRadius: '6px',
              textDecoration: 'none',
              fontWeight: 600,
              fontSize: '0.875rem',
            }}
          >
            Explore Rooms
          </Link>
        </div>
      </section>
    </main>
  );
};

export default NotFoundPage;
