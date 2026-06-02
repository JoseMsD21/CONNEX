const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;

// JWT_SECRET is required in all environments — server must not start without it.
// Never use a hardcoded fallback: anyone who reads the source code can forge valid tokens.
if (!JWT_SECRET) {
  throw new Error(
    'JWT_SECRET environment variable is not defined. ' +
    'Add it to your backend/.env file (see .env.example). ' +
    'Generate a secure value with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64\'))"'
  );
}

module.exports = async function authMiddleware(request, reply) {
  // Prefer HttpOnly cookie; fall back to Bearer header for backwards-compatibility
  // (tests and external API clients still use the Authorization header).
  const tokenFromCookie = request.cookies?.connex_access;
  const tokenFromHeader = extractBearerToken(request);
  const token = tokenFromCookie || tokenFromHeader;

  if (!token) {
    return reply.code(401).send({ success: false, error: 'Missing Authorization header' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    request.user = payload;
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return reply.code(401).send({
        success: false,
        error: 'Token expired',
        code: 'TOKEN_EXPIRED',
      });
    }
    return reply.code(401).send({ success: false, error: 'Invalid or expired token' });
  }
};

function extractBearerToken(request) {
  const authHeader = request.headers['authorization'] || request.headers['Authorization'];
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  return parts[1];
}
