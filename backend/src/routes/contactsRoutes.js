const controller    = require('../controllers/contactsController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

// MT-04: contacts routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_NAME_LENGTH    = 100;
const MAX_EMAIL_LENGTH   = 255;
const MAX_PHONE_LENGTH   = 50;
const MAX_COMPANY_LENGTH = 200;
const MAX_NOTES_LENGTH   = 2000;

// SEC-NEW-01: Schema for POST / — enforces required fields and max lengths.
const createContactSchema = {
  body: {
    type: 'object',
    required: ['name'],
    additionalProperties: false,
    properties: {
      name:    { type: 'string', maxLength: MAX_NAME_LENGTH },
      email:   { type: 'string', maxLength: MAX_EMAIL_LENGTH },
      phone:   { type: 'string', maxLength: MAX_PHONE_LENGTH },
      company: { type: 'string', maxLength: MAX_COMPANY_LENGTH },
      notes:   { type: 'string', maxLength: MAX_NOTES_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for PUT /:id — same fields as create; name is not required on update.
const updateContactSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name:    { type: 'string', maxLength: MAX_NAME_LENGTH },
      email:   { type: 'string', maxLength: MAX_EMAIL_LENGTH },
      phone:   { type: 'string', maxLength: MAX_PHONE_LENGTH },
      company: { type: 'string', maxLength: MAX_COMPANY_LENGTH },
      notes:   { type: 'string', maxLength: MAX_NOTES_LENGTH },
    },
  },
};

module.exports = async function contactsRoutes(fastify) {
  fastify.get('/',    { preHandler }, controller.getContacts);
  fastify.get('/:id', { preHandler }, controller.getContactById);
  fastify.post('/',   { preHandler, schema: createContactSchema }, controller.createContact);
  fastify.put('/:id',    { preHandler, schema: updateContactSchema }, controller.updateContact);
  fastify.delete('/:id', { preHandler }, controller.deleteContact);
};
