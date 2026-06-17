// pqrService.js — Frontend service for PQR (Peticiones, Quejas y Reclamos).
// Calls the Fase 4 PQR endpoints: /pqr (baseURL in api.js already includes /api)
// Components never call apiClient directly — always use this service.

import apiClient from './api';

const pqrService = {
  /**
   * Returns a paginated list of PQR tickets for the tenant.
   * @param {{ status?: string, page?: number, pageSize?: number }} params
   * @returns {Promise<{ tickets: Array, total: number, page: number, pageSize: number }>}
   */
  listTickets: async ({ status, page = 1, pageSize = 20 } = {}) => {
    const params = new URLSearchParams({ page, pageSize });
    if (status && status !== 'all') params.append('status', status);
    // api.js interceptor returns response.data directly — no .data unwrap needed
    return apiClient.get(`/pqr?${params.toString()}`);
  },

  /**
   * Creates a new PQR ticket.
   * @param {{ type: string, subject: string, description: string, contactId?: string, channel?: string }} data
   * @returns {Promise<{ ticket: object }>}
   */
  createTicket: async (data) => {
    // api.js interceptor returns response.data directly — no .data unwrap needed
    return apiClient.post('/pqr', data);
  },

  /**
   * Fetches a single ticket by its radicado (public identifier).
   * This endpoint is public — no auth required — but apiClient still sends
   * credentials in case the user is logged in (harmless extra header).
   * @param {string} radicado
   * @returns {Promise<{ ticket: object }>}
   */
  getTicket: async (radicado) => {
    // api.js interceptor returns response.data directly — no .data unwrap needed
    return apiClient.get(`/pqr/${radicado}`);
  },

  /**
   * Changes the status of a PQR ticket.
   * @param {string} ticketId  UUID of the ticket (not the radicado)
   * @param {string} status    New status: recibido | en_proceso | resuelto | cerrado
   * @param {string} [resolution]  Optional resolution text
   * @returns {Promise<{ ticket: object }>}
   */
  updateStatus: async (ticketId, status, resolution) => {
    const payload = { status };
    if (resolution) payload.resolution = resolution;
    // api.js interceptor returns response.data directly — no .data unwrap needed
    return apiClient.patch(`/pqr/${ticketId}/status`, payload);
  },

  /**
   * Lists all notes for a ticket.
   * @param {string} ticketId  UUID of the ticket
   * @returns {Promise<{ notes: Array }>}
   */
  listNotes: async (ticketId) => {
    // api.js interceptor returns response.data directly — no .data unwrap needed
    return apiClient.get(`/pqr/${ticketId}/notes`);
  },

  /**
   * Adds an internal note to a ticket.
   * @param {string} ticketId
   * @param {{ content: string, isInternal?: boolean }} data
   * @returns {Promise<{ note: object }>}
   */
  addNote: async (ticketId, { content, isInternal = true }) => {
    // api.js interceptor returns response.data directly — no .data unwrap needed
    return apiClient.post(`/pqr/${ticketId}/notes`, { content, isInternal });
  },
};

export default pqrService;
