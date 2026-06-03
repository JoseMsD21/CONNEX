/**
 * Utility to extract a single cookie value from a raw Cookie/Set-Cookie header string.
 * Used by the Socket.IO authentication middleware to read HttpOnly cookies
 * from the socket handshake headers without depending on the @fastify/cookie plugin.
 *
 * @param {string} cookieHeader - Raw cookie header string (e.g. "name1=val1; name2=val2")
 * @param {string} name         - Cookie name to look up
 * @returns {string|null}        - Decoded cookie value, or null if not found
 */
const parseCookieValue = (cookieHeader, name) => {
  if (!cookieHeader || !name) return null;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) continue;

    const cookieName  = pair.slice(0, eqIndex).trim();
    const cookieValue = pair.slice(eqIndex + 1).trim();

    if (cookieName === name) {
      try {
        return decodeURIComponent(cookieValue);
      } catch (_err) {
        return cookieValue;
      }
    }
  }

  return null;
};

module.exports = { parseCookieValue };
