/**
 * kbRoutes.js — Routes for the trainable KB (documents + AI agents).
 *
 * Registered under prefix /api/kb in index.js.
 * All routes require JWT authentication and tenant resolution.
 */

const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const kbController  = require('../controllers/knowledgeBaseDocumentController');

const preHandler = [auth, resolveTenant];

module.exports = async (fastify) => {
  // Documents
  fastify.get('/documents',      { preHandler }, kbController.listDocuments);
  fastify.post('/documents',     { preHandler }, kbController.addDocument);
  fastify.delete('/documents/:id', { preHandler }, kbController.deleteDocument);

  // AI Agents
  fastify.get('/agents',       { preHandler }, kbController.listAgents);
  fastify.post('/agents',      { preHandler }, kbController.createAgent);
  fastify.put('/agents/:id',   { preHandler }, kbController.updateAgent);
  fastify.delete('/agents/:id', { preHandler }, kbController.deleteAgent);
};
