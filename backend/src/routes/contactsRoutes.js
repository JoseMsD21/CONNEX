const controller    = require('../controllers/contactsController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

// MT-04: contacts routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async function contactsRoutes(fastify) {
  fastify.get('/',    { preHandler }, controller.getContacts);
  fastify.get('/:id', { preHandler }, controller.getContactById);
  fastify.post('/',   { preHandler, schema: { body: { type: 'object' } } }, controller.createContact);
  fastify.put('/:id',    { preHandler, schema: { body: { type: 'object' } } }, controller.updateContact);
  fastify.delete('/:id', { preHandler }, controller.deleteContact);
};
