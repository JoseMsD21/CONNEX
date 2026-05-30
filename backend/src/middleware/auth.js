const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be defined in production environment');
}
const FALLBACK_SECRET = 'dev_key_only_for_development';

module.exports = async function authMiddleware(request, reply) {
  const authHeader = request.headers['authorization'] || request.headers['Authorization'];
  if (!authHeader) {
    reply.code(401).send({ success: false, error: 'Missing Authorization header' });
    return;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    reply.code(401).send({ success: false, error: 'Invalid Authorization format' });
    return;
  }

  const token = parts[1];
  try {
    const secret = JWT_SECRET || FALLBACK_SECRET;
    const payload = jwt.verify(token, secret);
    request.user = payload;
  } catch (err) {
    reply.code(401).send({ success: false, error: 'Invalid or expired token' });
  }
};
