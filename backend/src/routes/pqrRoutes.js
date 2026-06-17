const pqrController = require('../controllers/pqrController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

// MT-04: protected PQR routes use [auth, resolveTenant].
// The public /:radicado endpoint (citizens checking their own case) keeps auth-free.
const preHandler = [auth, resolveTenant];

module.exports = async function pqrRoutes(fastify) {
  // Public endpoint — no JWT required (citizens can check their own radicado)
  fastify.get('/:radicado', pqrController.getByRadicado);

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
