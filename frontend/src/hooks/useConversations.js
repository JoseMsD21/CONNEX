import { useState, useEffect } from 'react';
import { chatService } from '../services/chatService';

export const useConversations = () => {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchConversations = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem('connex_token');
        
        if (!token) {
          setError('No autenticado. Por favor inicia sesión.');
          setConversations([]);
          setLoading(false);
          return;
        }

        const data = await chatService.getConversations();
        setConversations(data?.data || data?.items || []);
        setError(null);
      } catch (err) {
        console.error('Error fetching conversations:', err);
        setError(err.message || 'Error al cargar conversaciones');
        setConversations([]);
      } finally {
        setLoading(false);
      }
    };

    fetchConversations();
  }, []);

  return { conversations, loading, error };
};

export default useConversations;
