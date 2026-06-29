const jobQueue = require('../queues/jobQueue');
const { sendSuccess, sendError } = require('../utils/response');

// GET /api/jobs/:jobId/status
// Returns the current status object for a job enqueued via jobQueue.enqueueJob().
// Returns 404 when jobId is unknown (job was never created or TTL has expired).
const getJobStatus = async (request, reply) => {
  try {
    const { jobId } = request.params;
    const job = await jobQueue.getJobStatus(jobId);
    if (!job) return sendError(reply, 'Job no encontrado', 404);
    return sendSuccess(reply, job);
  } catch (error) {
    request.log.error({ err: error }, 'getJobStatus error');
    return sendError(reply, 'Error al obtener el estado del job', 500);
  }
};

module.exports = { getJobStatus };
