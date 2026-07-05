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

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_TYPE_LENGTH         = 20;   // 'peticion' | 'queja' | 'reclamo' — see PQR_TYPES in pqrService
const MAX_SUBJECT_LENGTH      = 200;
const MAX_DESCRIPTION_LENGTH  = 5000;
const MAX_ID_LENGTH           = 50;
const MAX_CHANNEL_LENGTH      = 30;
const MAX_STATUS_LENGTH       = 20; // see PQR_STATUSES in pqrService
const MAX_RESOLUTION_LENGTH   = 2000;
const MAX_NOTE_CONTENT_LENGTH = 5000;

// SEC-NEW-01: Schema for POST / — controller requires type, subject, description.
const createTicketSchema = {
  body: {
    type: 'object',
    required: ['type', 'subject', 'description'],
    additionalProperties: false,
    properties: {
      type:        { type: 'string', maxLength: MAX_TYPE_LENGTH },
      subject:     { type: 'string', maxLength: MAX_SUBJECT_LENGTH },
      description: { type: 'string', maxLength: MAX_DESCRIPTION_LENGTH },
      contactId:   { type: 'string', maxLength: MAX_ID_LENGTH },
      channel:     { type: 'string', maxLength: MAX_CHANNEL_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for PATCH /:id/status — controller requires status.
const updateStatusSchema = {
  body: {
    type: 'object',
    required: ['status'],
    additionalProperties: false,
    properties: {
      status:     { type: 'string', maxLength: MAX_STATUS_LENGTH },
      resolution: { type: 'string', maxLength: MAX_RESOLUTION_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for POST /:id/notes — controller requires non-empty content.
const addNoteSchema = {
  body: {
    type: 'object',
    required: ['content'],
    additionalProperties: false,
    properties: {
      content:    { type: 'string', maxLength: MAX_NOTE_CONTENT_LENGTH },
      isInternal: { type: 'boolean' },
    },
  },
};

module.exports = async function pqrRoutes(fastify) {
  // Public endpoint — no JWT required (citizens can check their own radicado)
  fastify.get('/:radicado', {
    config: { rateLimit: { max: PQR_PUBLIC_RATE_LIMIT_MAX, timeWindow: PQR_PUBLIC_RATE_WINDOW_MS } },
  }, pqrController.getByRadicado);

  // Protected endpoints — require JWT + tenant resolution
  fastify.post(
    '/',
    { preHandler, schema: createTicketSchema },
    pqrController.createTicket,
  );
  fastify.get('/', { preHandler }, pqrController.listTickets);
  fastify.patch(
    '/:id/status',
    { preHandler, schema: updateStatusSchema },
    pqrController.updateStatus,
  );

  // Notes — /:id/notes has two path segments so it does not collide with /:radicado
  fastify.get('/:id/notes', { preHandler }, pqrController.listNotes);
  fastify.post(
    '/:id/notes',
    { preHandler, schema: addNoteSchema },
    pqrController.addNote,
  );
};
