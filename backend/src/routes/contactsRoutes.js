const controller = require('../controllers/contactsController');
const auth = require('../middleware/auth');

module.exports = async function contactsRoutes(fastify) {
  fastify.get('/',    { preHandler: auth }, controller.getContacts);
  fastify.get('/:id', { preHandler: auth }, controller.getContactById);
  fastify.post('/',   { preHandler: auth, schema: { body: { type: 'object' } } }, controller.createContact);
  fastify.put('/:id', { preHandler: auth, schema: { body: { type: 'object' } } }, controller.updateContact);
};
