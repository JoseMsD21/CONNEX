import apiClient from './api';

const getContacts = async (params = {}) => {
  const response = await apiClient.get('/contacts', { params });
  return response;
};

const getContactById = async (id) => {
  const response = await apiClient.get(`/contacts/${id}`);
  return response.contact;
};

const createContact = async (payload) => {
  const response = await apiClient.post('/contacts', payload);
  return response.contact;
};

const updateContact = async (id, payload) => {
  const response = await apiClient.put(`/contacts/${id}`, payload);
  return response.contact;
};

export const contactsService = { getContacts, getContactById, createContact, updateContact };
export default contactsService;
