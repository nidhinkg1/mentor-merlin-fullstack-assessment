import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';

const CANONICAL_ORIGIN = 'https://mentor-merlin-frontend.vercel.app';

interface PageMeta {
  title: string;
  description: string;
  noIndex?: boolean;
  canonicalPath?: string;
}

const DEFAULT_META: PageMeta = {
  title: 'Mentor Merlin Hotel & Resort | Book Luxury Suites Direct',
  description:
    'Book rooms and luxury suites direct at Mentor Merlin Hotel & Resort. Check real-time availability, compare rates, and get instant reservation confirmation.',
  canonicalPath: '/',
};

const ROUTE_METADATA: Record<string, PageMeta> = {
  '/': DEFAULT_META,
  '/rooms': DEFAULT_META,
  '/login': {
    title: 'Sign In | Mentor Merlin Hotel & Resort',
    description:
      'Sign in to your Mentor Merlin Hotel & Resort account to manage reservations, message the front desk, or access authorized operations.',
    noIndex: true,
  },
  '/register': {
    title: 'Create Guest Account | Mentor Merlin Hotel & Resort',
    description:
      'Create a guest account at Mentor Merlin Hotel & Resort to book rooms online, apply promo codes, and manage your reservations.',
    noIndex: true,
  },
  '/my-reservations': {
    title: 'My Reservations | Mentor Merlin Hotel & Resort',
    description:
      'View, track, review, or cancel your confirmed and past hotel reservations at Mentor Merlin Hotel & Resort.',
    noIndex: true,
  },
  '/messages': {
    title: 'Concierge Messages | Mentor Merlin Hotel & Resort',
    description:
      'Private real-time messaging between guests and the Mentor Merlin Hotel & Resort front desk team.',
    noIndex: true,
  },
  '/staff': {
    title: 'Front Desk Operations | Mentor Merlin Hotel & Resort',
    description:
      'Authorized front desk operations terminal for daily arrivals, departures, check-in, check-out, and housekeeping.',
    noIndex: true,
  },
  '/staff/dashboard': {
    title: 'Front Desk Operations | Mentor Merlin Hotel & Resort',
    description:
      'Authorized front desk operations terminal for daily arrivals, departures, check-in, check-out, and housekeeping.',
    noIndex: true,
  },
  '/housekeeping': {
    title: 'Housekeeping Portal | Mentor Merlin Hotel & Resort',
    description:
      'Authorized housekeeping terminal for room turnover cleaning checklists, inspection requests, and maintenance reporting.',
    noIndex: true,
  },
  '/admin': {
    title: 'Administration Console | Mentor Merlin Hotel & Resort',
    description:
      'Authorized hotel administration console for room types, pricing, analytics, promo campaigns, and reservation oversight.',
    noIndex: true,
  },
  '/admin/dashboard': {
    title: 'Administration Console | Mentor Merlin Hotel & Resort',
    description:
      'Authorized hotel administration console for room types, pricing, analytics, promo campaigns, and reservation oversight.',
    noIndex: true,
  },
};

const NOT_FOUND_META: PageMeta = {
  title: 'Page Not Found | Mentor Merlin Hotel & Resort',
  description:
    'The requested page could not be found at Mentor Merlin Hotel & Resort. Return to the homepage or explore available rooms and suites.',
  noIndex: true,
};

const LOADING_PROTECTED_META: PageMeta = {
  title: 'Checking Access | Mentor Merlin Hotel & Resort',
  description: 'Verifying account session at Mentor Merlin Hotel & Resort.',
  noIndex: true,
};

const ACCESS_RESTRICTED_META: PageMeta = {
  title: 'Access Restricted | Mentor Merlin Hotel & Resort',
  description:
    'Authorized personnel only. Sign in with an authorized Mentor Merlin Hotel & Resort account to access this console.',
  noIndex: true,
};

const PROTECTED_PATHS = new Set([
  '/my-reservations',
  '/messages',
  '/housekeeping',
  '/staff/dashboard',
  '/admin/dashboard',
]);

/**
 * Centrally synchronizes <title>, <meta name="description">, and managed <meta name="robots">
 * with the active route and auth guard state without duplicating tags in <head>.
 */
export const RouteMetadata: React.FC = () => {
  const { pathname } = useLocation();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    let meta: PageMeta = ROUTE_METADATA[pathname] ?? NOT_FOUND_META;

    if (PROTECTED_PATHS.has(pathname)) {
      if (isLoading) {
        meta = LOADING_PROTECTED_META;
      } else if (
        pathname === '/admin/dashboard' &&
        user &&
        user.role !== 'admin'
      ) {
        meta = ACCESS_RESTRICTED_META;
      } else if (
        pathname === '/staff/dashboard' &&
        user &&
        user.role !== 'staff' &&
        user.role !== 'admin'
      ) {
        meta = ACCESS_RESTRICTED_META;
      } else if (
        pathname === '/housekeeping' &&
        user &&
        user.role !== 'housekeeper' &&
        user.role !== 'staff' &&
        user.role !== 'admin'
      ) {
        meta = ACCESS_RESTRICTED_META;
      }
    }

    document.title = meta.title;

    let descriptionMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!descriptionMeta) {
      descriptionMeta = document.createElement('meta');
      descriptionMeta.name = 'description';
      document.head.appendChild(descriptionMeta);
    }
    descriptionMeta.setAttribute('content', meta.description);

    const managedRobots = document.querySelector<HTMLMetaElement>(
      'meta[name="robots"][data-managed="route-metadata"]'
    );
    const existingRobots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');

    if (meta.noIndex) {
      if (managedRobots) {
        managedRobots.setAttribute('content', 'noindex');
      } else if (existingRobots) {
        existingRobots.setAttribute('content', 'noindex');
      } else {
        const robotsMeta = document.createElement('meta');
        robotsMeta.name = 'robots';
        robotsMeta.content = 'noindex';
        robotsMeta.setAttribute('data-managed', 'route-metadata');
        document.head.appendChild(robotsMeta);
      }
    } else if (managedRobots) {
      managedRobots.remove();
    }

    const managedCanonical = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"][data-managed="route-metadata"]'
    );
    const allCanonicals = document.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]');

    if (meta.canonicalPath && !meta.noIndex) {
      const canonicalUrl = `${CANONICAL_ORIGIN}${meta.canonicalPath}`;
      if (managedCanonical) {
        allCanonicals.forEach((el) => {
          if (el !== managedCanonical) el.remove();
        });
        managedCanonical.setAttribute('href', canonicalUrl);
      } else if (allCanonicals.length > 0) {
        const primary = allCanonicals[0];
        allCanonicals.forEach((el, idx) => {
          if (idx > 0) el.remove();
        });
        primary.setAttribute('href', canonicalUrl);
        primary.setAttribute('data-managed', 'route-metadata');
      } else {
        const canonicalLink = document.createElement('link');
        canonicalLink.rel = 'canonical';
        canonicalLink.href = canonicalUrl;
        canonicalLink.setAttribute('data-managed', 'route-metadata');
        document.head.appendChild(canonicalLink);
      }
    } else if (managedCanonical) {
      managedCanonical.remove();
    }
  }, [pathname, user, isLoading]);

  return null;
};

export default RouteMetadata;
