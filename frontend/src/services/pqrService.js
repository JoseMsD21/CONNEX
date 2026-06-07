// pqrService.js — Frontend service for PQR (Peticiones, Quejas y Reclamos).
// Calls the Fase 4 PQR endpoints: /api/pqr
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
    const res = await apiClient.get(`/api/pqr?${params.toString()}`);
    return res.data;
  },

  /**
   * Creates a new PQR ticket.
   * @param {{ type: string, subject: string, description: string, contactId?: string, channel?: string }} data
   * @returns {Promise<{ ticket: object }>}
   */
  createTicket: async (data) => {
    const res = await apiClient.post('/api/pqr', data);
    return res.data;
  },

  /**
   * Fetches a single ticket by its radicado (public identifier).
   * This endpoint is public — no auth required — but apiClient still sends
   * credentials in case the user is logged in (harmless extra header).
   * @param {string} radicado
   * @returns {Promise<{ ticket: object }>}
   */
  getTicket: async (radicado) => {
    const res = await apiClient.get(`/api/pqr/${radicado}`);
    return res.data;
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
    const res = await apiClient.patch(`/api/pqr/${ticketId}/status`, payload);
    return res.data;
  },
};

export default pqrService;
