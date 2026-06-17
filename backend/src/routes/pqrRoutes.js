const pqrController = require('../controllers/pqrController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

// MT-04: protected PQR routes use [auth, resolveTenant].
// The public /:radicado endpoint (citizens checking their own case) keeps auth-free.
const preHandler = [auth, resolveTenant];

// SEC-BAJO-03: rate limit the public radicado lookup to slow down enumeration.
// The radicado format (PQR-{YYYY}-{prefix}-{seq}) is predictable; 20 req/min
// is generous for legitimate citizens and still blocks automated scanners.
const PQR_PUBLIC_RATE_LIMIT_MAX = 20;
const PQR_PUBLIC_RATE_WINDOW_MS = 60 * 1000; // 1 minute

module.exports = async function pqrRoutes(fastify) {
  // Public endpoint — no JWT required (citizens can check their own radicado)
  fastify.get('/:radicado', {
    config: { rateLimit: { max: PQR_PUBLIC_RATE_LIMIT_MAX, timeWindow: PQR_PUBLIC_RATE_WINDOW_MS } },
  }, pqrController.getByRadicado);

  // Protected endpoints — require JWT + tenant resolution
  fastify.post(
    '/',
    { preHandler, schema: { body: { type: 'object' } } },
    pqrController.createTicket,
  );
  fastify.get('/', { preHandler }, pqrController.listTickets);
  fastify.patch(
    '/:id/status',
    { preHandler, schema: { body: { type: 'object' } } },
    pqrController.updateStatus,
  );

  // Notes — /:id/notes has two path segments so it does not collide with /:radicado
  fastify.get('/:id/notes', { preHandler }, pqrController.listNotes);
  fastify.post(
    '/:id/notes',
    { preHandler, schema: { body: { type: 'object' } } },
    pqrController.addNote,
  );
};
