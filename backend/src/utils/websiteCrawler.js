/**
 * websiteCrawler.js — Zero-dependency website crawler for KB ingestion (COMP-02).
 *
 * Uses Node 18+ native fetch and regex-based HTML/XML parsing — no cheerio, jsdom
 * or xml2js. backend/package.json has none of those, and adding one just for this
 * feature would break the project's zero-new-dependency convention for utils/.
 *
 * Every per-page operation (fetch, link extraction, text extraction) fails in
 * isolation and is skipped — one broken page must never abort the whole crawl.
 */

const dns = require('dns').promises;
const net = require('net');

const MAX_PAGES_PER_CRAWL = 50;
const CRAWL_FETCH_TIMEOUT_MS = 10000;
const DEFAULT_MAX_DEPTH = 3;

// ─── SSRF guard ─────────────────────────────────────────────────────────────

// sourceUrl (and every same-domain link discovered during the crawl) is
// fetched server-side with no user-facing response body returned to the
// caller — a classic SSRF vector. An owner/admin (SEC-KB-01 already restricts
// this endpoint to that role, but a compromised/malicious admin session is
// still a realistic threat model) could otherwise point the crawler at
// internal services or the cloud metadata endpoint (169.254.169.254, which
// leaks IAM credentials on AWS/Azure/GCP) and have the backend fetch it.
const isPrivateIPv4 = (ip) => {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) return false;
  const [a, b] = parts;
  if (a === 10) return true;                        // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true;  // 172.16.0.0/12
  if (a === 192 && b === 168) return true;           // 192.168.0.0/16
  if (a === 127) return true;                        // 127.0.0.0/8 — loopback
  if (a === 169 && b === 254) return true;           // 169.254.0.0/16 — link-local + cloud metadata
  if (a === 0) return true;                          // 0.0.0.0/8
  return false;
};

const isPrivateIPv6 = (ip) => {
  const normalized = ip.toLowerCase();
  return normalized === '::1'                 // loopback
    || normalized.startsWith('fe80:')          // link-local
    || normalized.startsWith('fc')             // unique local — fc00::/7
    || normalized.startsWith('fd');            // unique local — fc00::/7
};

// Rejects any resolved IPv4/IPv6 address that is private/loopback/link-local.
const assertResolvedAddressIsSafe = (address, family) => {
  const isUnsafe = family === 4 ? isPrivateIPv4(address) : isPrivateIPv6(address);
  if (isUnsafe) throw new Error(`Refusing to fetch private/internal address: ${address}`);
};

/**
 * SSRF guard: only http(s) is allowed, and the hostname must not resolve to a
 * private, loopback or link-local address (including the 169.254.169.254 cloud
 * metadata endpoint). Best-effort — DNS is resolved here at check-time, which
 * can differ from what Node's fetch resolves at request-time (DNS rebinding),
 * and automatic redirect-following is not re-validated per hop. Acceptable
 * residual risk for this owner/admin-only feature; closing it fully would
 * require pinning the resolved IP into the actual socket connection.
 *
 * @param {string} url
 * @throws {Error} when the URL must not be fetched
 */
const assertSafeToFetch = async (url) => {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Refusing to fetch unsafe protocol: ${parsed.protocol}`);
  }

  const hostname = parsed.hostname;
  if (hostname === 'localhost') throw new Error('Refusing to fetch localhost');

  const ipVersion = net.isIP(hostname);
  if (ipVersion === 4 || ipVersion === 6) {
    assertResolvedAddressIsSafe(hostname, ipVersion);
    return;
  }

  // Not an IP literal — resolve via DNS and check every address it maps to.
  const records = await dns.lookup(hostname, { all: true });
  for (const record of records) {
    assertResolvedAddressIsSafe(record.address, record.family);
  }
};

// ─── Fetch helper with timeout ────────────────────────────────────────────────

// Native fetch has no built-in timeout — worst case, a slow/hanging origin
// server accepts the connection but never responds, which would stall the
// whole crawl job (and its jobQueue worker slot) indefinitely without this.
const fetchWithTimeout = async (url, timeoutMs = CRAWL_FETCH_TIMEOUT_MS) => {
  await assertSafeToFetch(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

// ─── Sitemap parsing ───────────────────────────────────────────────────────────

const SITEMAP_URL_PATTERN = /sitemap[^/?#]*\.xml(?:$|[?#])/i;
const LOC_TAG_PATTERN = /<loc>\s*([^<\s][^<]*?)\s*<\/loc>/gi;

const isSitemapUrl = (url) => SITEMAP_URL_PATTERN.test(url);

/**
 * Downloads a sitemap.xml and extracts every URL inside <loc> tags.
 * Never throws — returns [] on any fetch/parse failure.
 *
 * @param {string} sitemapUrl
 * @returns {Promise<string[]>}
 */
const fetchSitemapUrls = async (sitemapUrl) => {
  try {
    const res = await fetchWithTimeout(sitemapUrl);
    if (!res.ok) return [];
    const xml = await res.text();

    const urls = [];
    let match;
    while ((match = LOC_TAG_PATTERN.exec(xml)) !== null) {
      urls.push(match[1].trim());
    }
    return urls.slice(0, MAX_PAGES_PER_CRAWL);
  } catch (err) {
    console.warn('websiteCrawler.fetchSitemapUrls failed:', err.message);
    return [];
  }
};

// ─── Glob matching ──────────────────────────────────────────────────────────────

// Simple glob → regex: escapes every regex-special char except '*', which
// becomes '.*'. Good enough for path patterns like "/blog/*" or "*.pdf".
const globToRegex = (glob) => {
  const escaped = glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
};

const matchesAnyGlob = (value, globs) => globs.some((glob) => globToRegex(glob).test(value));

/**
 * Applies includeGlobs/excludeGlobs to a URL path. Empty/undefined includeGlobs
 * means "allow everything not excluded" — the common case for a full-site crawl.
 *
 * @param {string} pathname
 * @param {string[]} [includeGlobs]
 * @param {string[]} [excludeGlobs]
 * @returns {boolean}
 */
const isPathAllowed = (pathname, includeGlobs = [], excludeGlobs = []) => {
  if (excludeGlobs.length > 0 && matchesAnyGlob(pathname, excludeGlobs)) return false;
  if (includeGlobs.length > 0 && !matchesAnyGlob(pathname, includeGlobs)) return false;
  return true;
};

// ─── Link extraction ────────────────────────────────────────────────────────────

const HREF_PATTERN = /<a\s+[^>]*href\s*=\s*["']([^"'#]+)["']/gi;

/**
 * Extracts same-domain absolute links from an HTML page, resolved against baseUrl.
 * Skips malformed hrefs individually instead of aborting the whole extraction.
 *
 * @param {string} html
 * @param {string} baseUrl
 * @returns {string[]}
 */
// Hrefs with an empty scheme (e.g. "://foo") don't throw when resolved via
// `new URL(href, baseUrl)` — the WHATWG parser silently treats the leading
// "://" as part of a relative path instead of rejecting it, which would let
// a malformed href slip into the crawl queue as a bogus same-domain URL.
const HAS_EMPTY_SCHEME = /^:\/\//;

const extractLinks = (html, baseUrl) => {
  const baseHost = new URL(baseUrl).hostname;
  const links = new Set();

  let match;
  while ((match = HREF_PATTERN.exec(html)) !== null) {
    if (HAS_EMPTY_SCHEME.test(match[1])) continue;
    try {
      const resolved = new URL(match[1], baseUrl);
      if (resolved.hostname === baseHost) links.add(resolved.href);
    } catch (_) {
      // malformed href — skip this single link, keep parsing the rest of the page
    }
  }
  return Array.from(links);
};

// ─── Page text/title extraction ─────────────────────────────────────────────────

/**
 * Extracts readable plain text from an HTML page — strips <script>/<style>
 * blocks, then all remaining tags, then collapses whitespace. Regex-based and
 * intentionally imperfect: it only needs to be good enough for RAG chunking.
 *
 * @param {string} html
 * @returns {string}
 */
const extractPageText = (html) => {
  const withoutScripts = html.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  const withoutStyles  = withoutScripts.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withoutTags    = withoutStyles.replace(/<[^>]+>/g, ' ');
  return withoutTags.replace(/\s+/g, ' ').trim();
};

/**
 * Extracts the <title> tag content, or null if absent/malformed.
 * @param {string} html
 * @returns {string|null}
 */
const extractPageTitle = (html) => {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return match ? match[1].trim().replace(/\s+/g, ' ') : null;
};

// ─── Crawl (non-sitemap) ─────────────────────────────────────────────────────────

// Fetches one page and returns { html, links } — or null on any failure.
// A single broken page must never abort the crawl (per-page fault isolation).
const fetchPageAndLinks = async (url) => {
  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const html = await res.text();
    return { html, links: extractLinks(html, url) };
  } catch (err) {
    console.warn(`websiteCrawler: failed to fetch ${url} — ${err.message}`);
    return null;
  }
};

// Pushes newly-discovered same-domain links into the BFS queue, respecting
// maxDepth, the visited set (cycle avoidance) and the include/exclude globs.
// Glob filtering happens here — BEFORE a link is enqueued to be visited.
const enqueueDiscoveredLinks = (queue, visited, links, depth, maxDepth, includeGlobs, excludeGlobs) => {
  if (depth >= maxDepth) return;
  for (const link of links) {
    if (visited.has(link)) continue;
    const pathname = new URL(link).pathname;
    if (!isPathAllowed(pathname, includeGlobs, excludeGlobs)) continue;
    visited.add(link);
    queue.push({ url: link, depth: depth + 1 });
  }
};

/**
 * Crawls a website starting at sourceUrl, following same-domain links up to
 * maxDepth, applying includeGlobs/excludeGlobs and a hard MAX_PAGES_PER_CRAWL
 * cap. Delegates to fetchSitemapUrls when sourceUrl looks like a sitemap.
 *
 * @param {{ sourceUrl: string, maxDepth?: number, includeGlobs?: string[], excludeGlobs?: string[] }} params
 * @returns {Promise<string[]>} URLs discovered, ready to be fetched + indexed by the job worker
 */
const crawlWebsite = async ({ sourceUrl, maxDepth = DEFAULT_MAX_DEPTH, includeGlobs = [], excludeGlobs = [] }) => {
  if (isSitemapUrl(sourceUrl)) return fetchSitemapUrls(sourceUrl);

  const visited = new Set([sourceUrl]);
  const queue = [{ url: sourceUrl, depth: 0 }];
  const collected = [];

  while (queue.length > 0 && collected.length < MAX_PAGES_PER_CRAWL) {
    const { url, depth } = queue.shift();
    const page = await fetchPageAndLinks(url);
    if (!page) continue;

    collected.push(url);
    enqueueDiscoveredLinks(queue, visited, page.links, depth, maxDepth, includeGlobs, excludeGlobs);
  }

  return collected;
};

module.exports = {
  MAX_PAGES_PER_CRAWL,
  CRAWL_FETCH_TIMEOUT_MS,
  fetchWithTimeout,
  fetchSitemapUrls,
  crawlWebsite,
  extractPageText,
  extractPageTitle,
  isPathAllowed,
  extractLinks,
  assertSafeToFetch,
};
