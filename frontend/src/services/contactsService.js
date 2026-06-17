import apiClient from './api';

const getContacts = async (params = {}) => {
  // sendSuccess spreads payload: { success, total, items, page, pageSize, timestamp }
  const response = await apiClient.get('/contacts', { params });
  return { items: response.items || [], total: response.total || 0, page: response.page || 0 };
};

const getContactById = async (id) => {
  // sendSuccess spreads payload: { success, contact, timestamp }
  const response = await apiClient.get(`/contacts/${id}`);
  return response.contact;
};

const createContact = async (payload) => {
  // sendSuccess spreads payload: { success, contact, timestamp }
  const response = await apiClient.post('/contacts', payload);
  return response.contact;
};

const updateContact = async (id, payload) => {
  // sendSuccess spreads payload: { success, contact, timestamp }
  const response = await apiClient.put(`/contacts/${id}`, payload);
  return response.contact;
};

const deleteContact = async (id) => {
  await apiClient.delete(`/contacts/${id}`);
};

export const contactsService = { getContacts, getContactById, createContact, updateContact, deleteContact };
export default contactsService;
