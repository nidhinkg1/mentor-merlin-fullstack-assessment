import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const MANAGED_ATTR = 'data-managed';
const MANAGED_VALUE = 'structured-data';
const MANAGED_SELECTOR = `script[type="application/ld+json"][${MANAGED_ATTR}="${MANAGED_VALUE}"]`;

const PUBLIC_HOTEL_PATHS = new Set(['/', '/rooms']);

const HOTEL_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'Hotel',
  '@id': 'https://mentor-merlin-frontend.vercel.app/#hotel',
  name: 'Mentor Merlin Hotel & Resort',
  url: 'https://mentor-merlin-frontend.vercel.app/',
  description:
    'Book rooms and luxury suites direct at Mentor Merlin Hotel & Resort. Check real-time availability, compare rates, and get instant reservation confirmation.',
} as const;

const HOTEL_SCHEMA_JSON = JSON.stringify(HOTEL_SCHEMA);

const removeManagedStructuredData = (): void => {
  document.head.querySelectorAll(MANAGED_SELECTOR).forEach((el) => {
    el.remove();
  });
};

/**
 * Injects a single managed Schema.org Hotel JSON-LD script in <head> on
 * public hotel discovery routes (/ and /rooms) and removes it on all other routes.
 */
export const StructuredData: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!PUBLIC_HOTEL_PATHS.has(pathname)) {
      removeManagedStructuredData();
      return undefined;
    }

    const existingScripts = Array.from(
      document.head.querySelectorAll<HTMLScriptElement>(MANAGED_SELECTOR)
    );
    const script = existingScripts[0] ?? document.createElement('script');

    existingScripts.slice(1).forEach((duplicate) => {
      duplicate.remove();
    });

    script.type = 'application/ld+json';
    script.setAttribute(MANAGED_ATTR, MANAGED_VALUE);
    if (script.textContent !== HOTEL_SCHEMA_JSON) {
      script.textContent = HOTEL_SCHEMA_JSON;
    }

    if (!script.parentNode) {
      document.head.appendChild(script);
    }

    return () => {
      removeManagedStructuredData();
    };
  }, [pathname]);

  return null;
};

export default StructuredData;
