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
  // In production, only accept the HttpOnly cookie to minimize the attack surface:
  // Bearer tokens in Authorization headers are vulnerable to XSS token theft.
  // In non-production environments (dev, test), Bearer is also accepted so that
  // integration tests and CLI tools can authenticate without a cookie jar.
  const tokenFromCookie = request.cookies?.connex_access;
  const isProduction = process.env.NODE_ENV === 'production';
  const tokenFromHeader = isProduction ? null : extractBearerToken(request);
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
