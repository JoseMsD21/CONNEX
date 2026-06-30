import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// Search is powered by Meilisearch. All functions return empty results when
// MEILISEARCH_URL is not configured in the backend (graceful no-op).

// Performs a full-text search across all indexes.
// query: string, index: 'kb_articles' | 'conversations' | 'contacts' | 'messages'
const searchGlobal = async (query, index) => {
  const params = { q: query };
  if (index) params.index = index;
  const response = await apiClient.get('/search', { params });
  return response.results ?? response.data ?? [];
};

// Searches only in conversations.
const searchConversations = async (query) => searchGlobal(query, 'conversations');

// Searches only in contacts.
const searchContacts = async (query) => searchGlobal(query, 'contacts');

// Searches only in messages.
const searchMessages = async (query) => searchGlobal(query, 'messages');

// Searches only in knowledge-base articles.
const searchKnowledgeBase = async (query) => searchGlobal(query, 'kb_articles');

export const searchService = {
  searchGlobal,
  searchConversations,
  searchContacts,
  searchMessages,
  searchKnowledgeBase,
};
export default searchService;
