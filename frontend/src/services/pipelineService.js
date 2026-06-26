import apiClient from './api';

// Pipeline service — manages sales pipeline stages and conversation/contact assignments.
// The axios interceptor in api.js already unwraps response.data, so every
// function here receives the parsed body directly (no extra .data access needed).
const pipelineService = {
  // GET /api/pipeline/stages — list all stages for the caller's tenant
  async getStages() {
    const res = await apiClient.get('/pipeline/stages');
    return res?.stages ?? [];
  },

  // POST /api/pipeline/stages — create a new stage (admin/owner only)
  async createStage(data) {
    const res = await apiClient.post('/pipeline/stages', data);
    return res?.stage ?? null;
  },

  // PUT /api/pipeline/stages/:id — update an existing stage (admin/owner only)
  async updateStage(id, data) {
    const res = await apiClient.put(`/pipeline/stages/${id}`, data);
    return res?.stage ?? null;
  },

  // DELETE /api/pipeline/stages/:id — delete a stage (admin/owner only)
  async deleteStage(id) {
    return apiClient.delete(`/pipeline/stages/${id}`);
  },

  // PATCH /api/pipeline/conversations/:id/stage — assign conversation to a stage
  async assignConversationToStage(conversationId, stageId) {
    return apiClient.patch(`/pipeline/conversations/${conversationId}/stage`, { stageId });
  },

  // POST /api/pipeline/contacts/:contactId/move — move a contact to a pipeline stage.
  // Accepts optional notes for CRM follow-up tracking.
  // Uses UPSERT semantics on the backend — one stage entry per contact per tenant.
  async moveContact(contactId, stageId, notes) {
    const body = { stageId };
    if (notes !== undefined && notes !== null) body.notes = notes;
    const res = await apiClient.post(`/pipeline/contacts/${contactId}/move`, body);
    return res?.record ?? null;
  },

  // GET /api/pipeline/board — full Kanban board with all stages and their contacts
  async getKanbanBoard() {
    const res = await apiClient.get('/pipeline/board');
    return res ?? { stages: [] };
  },
};

export default pipelineService;
