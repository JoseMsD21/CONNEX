const conversationStatusesController = require('../controllers/conversationStatusesController');
const chatController                 = require('../controllers/chatController');
const auth                           = require('../middleware/auth');
const resolveTenant                  = require('../middleware/resolveTenant');

const preHandler = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_STATUS_NAME_LENGTH = 100;
const MAX_HEX_COLOR_LENGTH   = 7; // '#RRGGBB' — matches HEX_COLOR_PATTERN in the controller
const MAX_STATUS_ID_LENGTH   = 50;

// SEC-NEW-01: Schema for POST /conversation-statuses — controller requires name and color.
const createConversationStatusSchema = {
  body: {
    type: 'object',
    required: ['name', 'color'],
    additionalProperties: false,
    properties: {
      name:  { type: 'string', maxLength: MAX_STATUS_NAME_LENGTH },
      color: { type: 'string', maxLength: MAX_HEX_COLOR_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for PATCH /conversations/:id/status.
// statusId is explicitly nullable — null clears the custom status (see chatController).
const updateConversationCustomStatusSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      statusId: { type: ['string', 'null'], maxLength: MAX_STATUS_ID_LENGTH },
    },
  },
};

module.exports = async function conversationStatusesRoutes(fastify) {
  fastify.get('/conversation-statuses',  { preHandler }, conversationStatusesController.getConversationStatuses);
  fastify.post('/conversation-statuses', { preHandler, schema: createConversationStatusSchema }, conversationStatusesController.createConversationStatus);
  // PATCH /conversations/:id/status — updates statusId (custom status FK), not the built-in status enum.
  // Registered here alongside GET/POST for conversation-statuses to keep all statusId-related routes together.
  fastify.patch('/conversations/:id/status', { preHandler, schema: updateConversationCustomStatusSchema }, chatController.updateConversationCustomStatus);
};
