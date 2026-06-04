import { io } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const SOCKET_URL = API_URL.replace('/api', ''); // Get base URL (http://localhost:4000)

let socket = null;

// Track the active conversation room so we can re-join after reconnect
let activeConversationId = null;

export const socketService = {
  // Initialize socket connection
  connect: () => {
    if (socket && socket.connected) {
      return socket;
    }

    socket = io(SOCKET_URL, {
      // withCredentials sends the HttpOnly connex_access cookie so the
      // Socket.IO auth middleware on the server can validate the JWT.
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5,
    });

    socket.on('connect', () => {
      // Re-join the active conversation room after reconnect to avoid missing messages
      if (activeConversationId) {
        socket.emit('joinConversation', { conversationId: activeConversationId });
      }
    });

    socket.on('disconnect', () => {
      // Disconnect handled by reconnection config above
    });

    socket.on('error', (err) => {
      console.error('Socket error:', err);
    });

    return socket;
  },

  // Disconnect socket
  disconnect: () => {
    if (socket) {
      socket.disconnect();
      socket = null;
      activeConversationId = null;
    }
  },

  // Listen for new messages (real-time).
  // Returns an off() function the caller must invoke on cleanup to prevent listener leaks.
  onMessage: (callback) => {
    if (!socket) socketService.connect();
    socket.on('message', callback);
    return () => socket?.off('message', callback);
  },

  // Listen for message updates.
  // Returns an off() cleanup function.
  onMessageUpdate: (callback) => {
    if (!socket) socketService.connect();
    socket.on('messageUpdate', callback);
    return () => socket?.off('messageUpdate', callback);
  },

  // Listen for conversation updates.
  // Returns an off() cleanup function.
  onConversationUpdate: (callback) => {
    if (!socket) socketService.connect();
    socket.on('conversationUpdate', callback);
    return () => socket?.off('conversationUpdate', callback);
  },

  // Listen for real-time assignment changes emitted by chatController.assignConversationToMember.
  // Returns an off() cleanup function.
  onConversationAssigned: (callback) => {
    if (!socket) socketService.connect();
    socket.on('conversationAssigned', callback);
    return () => socket?.off('conversationAssigned', callback);
  },

  // Listen for new Telegram conversations arriving via webhook broadcast.
  // Returns an off() cleanup function.
  onNewTelegramMessage: (callback) => {
    if (!socket) socketService.connect();
    socket.on('newTelegramMessage', callback);
    return () => socket?.off('newTelegramMessage', callback);
  },

  // Listen for new WhatsApp conversations arriving via webhook broadcast.
  // Returns an off() cleanup function.
  onNewWhatsAppMessage: (callback) => {
    if (!socket) socketService.connect();
    socket.on('newWhatsAppMessage', callback);
    return () => socket?.off('newWhatsAppMessage', callback);
  },

  // Listen for AI escalation events — emitted when sentiment analysis or escalation
  // keywords trigger a handoff to a human agent.
  // Returns an off() cleanup function.
  onConversationEscalated: (callback) => {
    if (!socket) socketService.connect();
    socket.on('conversationEscalated', callback);
    return () => socket?.off('conversationEscalated', callback);
  },

  // Emit message (sent from frontend, received by backend)
  sendMessageEvent: (conversationId, message) => {
    if (!socket) socketService.connect();
    socket.emit('sendMessage', { conversationId, message });
  },

  // Join a conversation room (for targeted messages).
  // Stores the conversationId so the socket can re-join after reconnect.
  joinConversation: (conversationId) => {
    if (!socket) socketService.connect();
    activeConversationId = conversationId;
    socket.emit('joinConversation', { conversationId });
  },

  // Leave a conversation room.
  // Clears the stored conversationId so reconnects do not re-join this room.
  leaveConversation: (conversationId) => {
    if (!socket) socketService.connect();
    if (activeConversationId === conversationId) {
      activeConversationId = null;
    }
    socket.emit('leaveConversation', { conversationId });
  },

  // Get current socket instance
  getSocket: () => socket,
};
