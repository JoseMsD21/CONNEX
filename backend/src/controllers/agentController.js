const agentService = require('../services/agentService');
const { sendSuccess, sendError } = require('../utils/response');

exports.getAgents = async (request, reply) => {
  try {
    const agents = await agentService.getAllAgents();
    return sendSuccess(reply, agents, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getAgents error');
    return sendError(reply, 'Error al obtener agentes', 500);
  }
};
