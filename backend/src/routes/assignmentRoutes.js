const assignmentController = require('../controllers/assignmentController');
const crmController        = require('../controllers/crmContactsController');
const auth                 = require('../middleware/auth');
const resolveTenant        = require('../middleware/resolveTenant');
const requireRole          = require('../middleware/requireRole');

// MT-04: all assignment and custom-field routes use [auth, resolveTenant].
// Routes using :tenantId path param still need resolveTenant so controllers
// can use request.tenantId consistently instead of request.params.tenantId.
const preHandler = [auth, resolveTenant];

// DEUDA-COMP05-02: writing assignment config (routing strategy, business
// hours, new/returning-customer team lists) is tenant-wide sensitive
// configuration — restricted to owner/admin, same convention as KB/IA
// config writes (SEC-KB-01). Reads stay open to any tenant member.
const adminPreHandler = [auth, resolveTenant, requireRole(['owner', 'admin'])];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_STATUS_LENGTH   = 20;
const MAX_MESSAGE_LENGTH  = 500;   // overflow/afterHours/queueTimeout messages shown to end users
const MAX_JSON_BLOB_LENGTH = 5000; // businessHours is a serialized JSON blob (days/hours per tenant)
const MAX_TIMEZONE_LENGTH = 100;
const MAX_FIELD_KEY_LENGTH   = 100;
const MAX_LABEL_LENGTH       = 200;
const MAX_FIELD_TYPE_LENGTH  = 50;
const MAX_OPTION_LENGTH      = 100;
const MAX_OPTIONS_COUNT      = 50; // reasonable cap for a select/multiselect field
const MAX_STRATEGY_LENGTH    = 20;
const MAX_MEMBER_ID_LENGTH   = 50;
const MAX_TEAM_MEMBER_IDS_COUNT = 200; // COMP-05: cap on newCustomer/returningCustomer team lists

// SEC-NEW-01: Schema for PUT /tenants/:tenantId/assignment-config.
// All fields optional — updateAssignmentConfig merges only the provided keys (partial update).
const updateAssignmentConfigSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      assignmentMode:       { type: 'string', enum: ['manual', 'automatic'] },
      defaultMaxConcurrent: { type: 'number', minimum: 0 },
      maxQueueSize:         { type: 'number', minimum: 0 },
      queueTimeoutMinutes:  { type: 'number', minimum: 0 },
      overflowMessage:      { type: ['string', 'null'], maxLength: MAX_MESSAGE_LENGTH },
      afterHoursMessage:    { type: ['string', 'null'], maxLength: MAX_MESSAGE_LENGTH },
      queueTimeoutMessage:  { type: ['string', 'null'], maxLength: MAX_MESSAGE_LENGTH },
      businessHours:        { type: ['string', 'null'], maxLength: MAX_JSON_BLOB_LENGTH },
      timezone:             { type: 'string', maxLength: MAX_TIMEZONE_LENGTH },
      // COMP-05 — routing strategy fields (see assignmentService.js selectAgentByStrategy)
      assignmentStrategy:   {
        type: 'string',
        enum: ['load_based', 'round_robin', 'shift_based', 'customer_type', 'language_based'],
        maxLength: MAX_STRATEGY_LENGTH,
      },
      roundRobinLastMemberId: { type: ['string', 'null'], maxLength: MAX_MEMBER_ID_LENGTH },
      newCustomerTeamMemberIds: {
        type: 'array',
        maxItems: MAX_TEAM_MEMBER_IDS_COUNT,
        items: { type: 'string', maxLength: MAX_MEMBER_ID_LENGTH },
      },
      returningCustomerTeamMemberIds: {
        type: 'array',
        maxItems: MAX_TEAM_MEMBER_IDS_COUNT,
        items: { type: 'string', maxLength: MAX_MEMBER_ID_LENGTH },
      },
    },
  },
};

// SEC-NEW-01: Schema for PUT /agent/status — controller requires `status`.
const setAgentStatusSchema = {
  body: {
    type: 'object',
    required: ['status'],
    additionalProperties: false,
    properties: {
      status: { type: 'string', maxLength: MAX_STATUS_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for POST/PUT /tenants/:tenantId/contact-fields.
// Controller requires fieldKey and label; fieldType/options/isRequired/displayOrder are optional.
const contactFieldSchema = {
  body: {
    type: 'object',
    required: ['fieldKey', 'label'],
    additionalProperties: false,
    properties: {
      fieldKey:     { type: 'string', maxLength: MAX_FIELD_KEY_LENGTH },
      label:        { type: 'string', maxLength: MAX_LABEL_LENGTH },
      fieldType:    { type: 'string', maxLength: MAX_FIELD_TYPE_LENGTH },
      options:      {
        type: 'array',
        maxItems: MAX_OPTIONS_COUNT,
        items: { type: 'string', maxLength: MAX_OPTION_LENGTH },
      },
      isRequired:   { type: 'boolean' },
      displayOrder: { type: 'number' },
    },
  },
};

module.exports = async function assignmentRoutes(fastify) {
  fastify.get(
    '/tenants/:tenantId/assignment-config',
    { preHandler },
    assignmentController.getAssignmentConfig,
  );
  fastify.put(
    '/tenants/:tenantId/assignment-config',
    { preHandler: adminPreHandler, schema: updateAssignmentConfigSchema },
    assignmentController.updateAssignmentConfig,
  );
  fastify.get(
    '/tenants/:tenantId/agent-load',
    { preHandler },
    assignmentController.getTeamLoadSnapshot,
  );

  // Agent self-service: read own current status
  fastify.get(
    '/agent/status',
    { preHandler },
    assignmentController.getAgentStatus,
  );

  // Agent self-service status update
  fastify.put(
    '/agent/status',
    { preHandler, schema: setAgentStatusSchema },
    assignmentController.setAgentStatus,
  );

  // Custom contact field definitions (tenant-scoped)
  fastify.get(
    '/tenants/:tenantId/contact-fields',
    { preHandler },
    crmController.getCustomFieldDefinitions,
  );
  fastify.post(
    '/tenants/:tenantId/contact-fields',
    { preHandler, schema: contactFieldSchema },
    crmController.createCustomFieldDefinition,
  );
  fastify.put(
    '/tenants/:tenantId/contact-fields/:fieldId',
    { preHandler, schema: contactFieldSchema },
    crmController.updateCustomFieldDefinition,
  );
};
