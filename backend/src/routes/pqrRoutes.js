const pqrController = require('../controllers/pqrController');
const auth = require('../middleware/auth');

// Routes mounted at /api/pqr prefix
module.exports = async function pqrRoutes(fastify) {
  // Public endpoint — no JWT required (citizens can check their own radicado)
  fastify.get('/:radicado', pqrController.getByRadicado);

  // Protected endpoints — require JWT
  fastify.post(
    '/',
    { preHandler: auth, schema: { body: { type: 'object' } } },
    pqrController.createTicket,
  );
  fastify.get('/', { preHandler: auth }, pqrController.listTickets);
  fastify.patch(
    '/:id/status',
    { preHandler: auth, schema: { body: { type: 'object' } } },
    pqrController.updateStatus,
  );
};
