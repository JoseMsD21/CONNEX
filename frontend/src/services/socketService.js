import { io } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const SOCKET_URL = API_URL.replace('/api', ''); // Get base URL (http://localhost:4000)

let socket = null;

// MT-05: track both conversationId and tenantId so the socket can re-join
// the correctly-scoped room after reconnect without missing messages.
let activeConversationId = null;
let activeTenantId = null;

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
      // MT-05: re-join with both conversationId and tenantId so the server places
      // the socket in the correct tenant-scoped room after reconnect.
      if (activeConversationId) {
        socket.emit('joinConversation', {
          conversationId: activeConversationId,
          tenantId: activeTenantId,
        });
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
      activeTenantId = null;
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

  // Listen for agent status changes — emitted when any member updates their availability.
  // Payload: { memberId, newStatus, ... }
  // Returns an off() cleanup function.
  onAgentStatusChanged: (callback) => {
    if (!socket) socketService.connect();
    socket.on('agentStatusChanged', callback);
    return () => socket?.off('agentStatusChanged', callback);
  },

  // Listen for incoming notifications — emitted when the server pushes a new
  // notification to the connected user.
  // Payload: { notification: { id, title, body, read, createdAt, ... } }
  // Returns an off() cleanup function.
  onNotificationReceived: (callback) => {
    if (!socket) socketService.connect();
    socket.on('notificationReceived', callback);
    return () => socket?.off('notificationReceived', callback);
  },

  // Emit message (sent from frontend, received by backend)
  sendMessageEvent: (conversationId, message) => {
    if (!socket) socketService.connect();
    socket.emit('sendMessage', { conversationId, message });
  },

  // Join a conversation room (for targeted messages).
  // MT-05: tenantId is included so the server places the socket in the correct
  // tenant-scoped room (tenant:{tenantId}:conversation:{id}).
  // Reads tenantId from authService to avoid passing it as an argument everywhere.
  joinConversation: (conversationId) => {
    if (!socket) socketService.connect();
    activeConversationId = conversationId;
    // Import lazily to avoid circular dependency with authService
    const authService = require('./authService').default;
    activeTenantId = authService.getUser()?.tenantId || 'default';
    socket.emit('joinConversation', { conversationId, tenantId: activeTenantId });
  },

  // Leave a conversation room.
  // Clears the stored conversationId so reconnects do not re-join this room.
  leaveConversation: (conversationId) => {
    if (!socket) socketService.connect();
    if (activeConversationId === conversationId) {
      activeConversationId = null;
      activeTenantId = null;
    }
    socket.emit('leaveConversation', { conversationId });
  },

  // Get current socket instance
  getSocket: () => socket,
};
