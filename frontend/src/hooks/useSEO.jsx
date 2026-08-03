import React from 'react';
import { Helmet } from 'react-helmet-async';

const SITE_NAME = 'CONNEX';
const DEFAULT_OG_TYPE = 'website';
const TWITTER_CARD_TYPE = 'summary_large_image';

// Public base URL used to build absolute canonical/og:url values. It matches
// the domain already referenced elsewhere in the codebase for real contact
// addresses (see frontend/src/components/pages/ContactoPage.jsx and
// frontend/src/data/companyInfo.js), so this is not an invented domain.
export const SITE_BASE_URL = 'https://connex.io';

// TEMPORARY PLACEHOLDER — there is no marketing-ready 1200x630 og-image.png
// yet (see docs/PENDING.md UX-APP-04). Falling back to the existing brand
// favicon keeps og:image non-empty instead of pointing at a missing file,
// but note most social scrapers (Facebook, LinkedIn, X) do not reliably
// render SVG previews — this MUST be replaced with a real PNG by a designer
// before relying on link-preview cards in production.
export const DEFAULT_OG_IMAGE = `${SITE_BASE_URL}/favicon.svg`;

// Builds an absolute URL from a site-relative path (e.g. "/precios").
// Falls back to the site root when no path is provided.
function toAbsoluteUrl(path) {
  if (!path) return SITE_BASE_URL;
  return path.startsWith('http') ? path : `${SITE_BASE_URL}${path}`;
}

// Appends the site name to a page title unless it's already present, so
// every page gets a consistent "<Page> — CONNEX" browser-tab title without
// callers having to repeat the suffix themselves.
function withSiteName(title) {
  return title.includes(SITE_NAME) ? title : `${title} — ${SITE_NAME}`;
}

// Reusable SEO hook: each public page passes its own honest title/description
// and gets back a <Helmet> element with <title>, meta description, Open
// Graph, Twitter Card and a canonical link. Rendered by the caller wherever
// it fits in the JSX tree — Helmet itself renders nothing visible, it only
// writes into <head> via the HelmetProvider mounted in src/index.jsx.
export default function useSEO({ title, description, image = DEFAULT_OG_IMAGE, url, type = DEFAULT_OG_TYPE }) {
  const fullTitle = withSiteName(title);
  const canonicalUrl = toAbsoluteUrl(url);
  const absoluteImage = toAbsoluteUrl(image);

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonicalUrl} />

      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={absoluteImage} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={SITE_NAME} />

      <meta name="twitter:card" content={TWITTER_CARD_TYPE} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={absoluteImage} />
    </Helmet>
  );
}
