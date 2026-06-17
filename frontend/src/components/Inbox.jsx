import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MessageCircle, Send, Zap, AlertCircle, User, Clock, UserCheck, ArrowLeft, Brain, AlertTriangle, X, Tag, Plus, Trash2 } from 'lucide-react';
import { chatService } from '../services/chatService';
import { socketService } from '../services/socketService';
import telegramService from '../services/telegramService';
import whatsappService from '../services/whatsappService';
import agentService from '../services/agentService';
import tagsService from '../services/tagsService';
import { useSettings } from '../context/SettingsContext';
import authService from '../services/authService';
import EmptyStateWithCTA from './EmptyStateWithCTA';
import { MOCK_CONVERSATIONS } from '../data/mockConversations';

// Channel display metadata
const CHANNEL_META = {
  telegram: { label: 'Telegram',  color: 'bg-blue-500/20 text-blue-300',    dot: 'bg-blue-400' },
  whatsapp: { label: 'WhatsApp',  color: 'bg-green-500/20 text-green-300',  dot: 'bg-green-400' },
  facebook: { label: 'Facebook',  color: 'bg-indigo-500/20 text-indigo-300', dot: 'bg-indigo-400' },
  email:    { label: 'Email',     color: 'bg-yellow-500/20 text-yellow-300', dot: 'bg-yellow-400' },
  web:      { label: 'Web',       color: 'bg-gray-500/20 text-gray-300',    dot: 'bg-gray-400' },
};

// Status badge styles
const STATUS_META = {
  open:    { label: 'Abierta',   color: 'bg-green-900/40 text-green-400 border border-green-700/50' },
  pending: { label: 'Pendiente', color: 'bg-yellow-900/40 text-yellow-400 border border-yellow-700/50' },
  closed:  { label: 'Cerrada',   color: 'bg-gray-700/60 text-gray-400 border border-gray-600/50' },
};

// Thresholds for unanswered-time urgency badges (in minutes)
const URGENCY_HIGH_MIN = 180;  // >3h = red
const URGENCY_MED_MIN  = 60;   // >1h = orange

const getChannelMeta = (channel) => CHANNEL_META[channel] || CHANNEL_META.web;

// Returns the ISO timestamp of the last message sent by a non-agent, or null
const getLastClientMessageAt = (conversation) => {
  const messages = conversation.messages || [];
  const clientMessages = messages.filter((m) => m.senderId !== 'agent');
  if (clientMessages.length === 0) return null;
  return clientMessages[clientMessages.length - 1].createdAt || null;
};

// Returns minutes elapsed since a given ISO timestamp
const minutesSince = (isoTimestamp) => {
  if (!isoTimestamp) return 0;
  return (Date.now() - new Date(isoTimestamp).getTime()) / 60_000;
};

// Returns null | 'medium' | 'high' depending on how long the last client message
// has been waiting for an agent reply on an open conversation
const getResponseUrgency = (conversation) => {
  if (conversation.status === 'closed') return null;
  const lastClientAt = getLastClientMessageAt(conversation);
  const referenceAt  = lastClientAt || conversation.createdAt;
  const elapsed      = minutesSince(referenceAt);
  if (elapsed >= URGENCY_HIGH_MIN) return 'high';
  if (elapsed >= URGENCY_MED_MIN)  return 'medium';
  return null;
};

// Routes the send to the correct channel service
const dispatchSendMessage = (conversation, content) => {
  const { id: conversationId, channel, participantId } = conversation;
  if (channel === 'telegram') return telegramService.sendReply(conversationId, participantId, content);
  if (channel === 'whatsapp') return whatsappService.sendReply(conversationId, participantId, content);
  return chatService.sendMessage(conversationId, { senderId: 'agent', content });
};

function DemoBanner({ onDismiss }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-blue-900/30 border-b border-blue-700/40 text-blue-300 text-xs">
      <Zap size={14} className="shrink-0 text-blue-400" />
      <span className="flex-1">Vista de demostración — conecta un canal real en <strong>Configuración → Integraciones</strong> para ver conversaciones reales.</span>
      <button onClick={onDismiss} className="text-blue-400 hover:text-white transition text-xs shrink-0">✕</button>
    </div>
  );
}

// Pill badge showing how long the last client message has been waiting
function ResponseUrgencyBadge({ urgency }) {
  if (!urgency) return null;
  const isHigh = urgency === 'high';
  const styles = isHigh
    ? 'bg-red-900/40 text-red-400 border border-red-700/50'
    : 'bg-orange-900/40 text-orange-400 border border-orange-700/50';
  const label = isHigh ? '>3h sin respuesta' : '>1h sin respuesta';
  return (
    <span className={`flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded font-medium ${styles}`}>
      <Clock size={10} />
      {label}
    </span>
  );
}

export default function Inbox({ searchTerm = '', filterStatus = 'all', onNavigateToSettings }) {
  const { t, formatTime } = useSettings();
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messageText, setMessageText] = useState('');
  const [conversations, setConversations] = useState([]);
  const [isMockData, setIsMockData] = useState(false);
  const [showDemoBanner, setShowDemoBanner] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [agents, setAgents] = useState([]);
  const [assigningAgent, setAssigningAgent] = useState(false);
  const [assignError, setAssignError] = useState(null);
  const [escalatedAlert, setEscalatedAlert] = useState(null);
  const [availableTags, setAvailableTags] = useState([]);
  const [conversationTags, setConversationTags] = useState([]);
  const [showTagSelector, setShowTagSelector] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    socketService.connect();
    loadConversations();

    // Register listeners and capture their off() cleanup functions to prevent
    // listener accumulation when the component remounts (e.g. navigation, StrictMode).
    const offMessage = socketService.onMessage((data) => {
      updateConversationWithMessage(data);
    });

    // Update assignment state in real time when another session assigns a conversation
    const offAssigned = socketService.onConversationAssigned(({ conversationId, memberId }) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, assignedToMember: memberId } : c))
      );
      setSelectedConversation((prev) =>
        prev?.id === conversationId ? { ...prev, assignedToMember: memberId } : prev
      );
    });

    // Add new Telegram conversations to the list when they arrive via webhook.
    // If the inbox was showing mock data, replace it with the real conversation.
    const offTelegram = socketService.onNewTelegramMessage(({ conversation }) => {
      if (!conversation) return;
      setIsMockData(false);
      setConversations((prev) => {
        const filteredPrev = prev.filter((c) => !c._isMock);
        const alreadyExists = filteredPrev.some((c) => c.id === conversation.id);
        if (alreadyExists) return filteredPrev;
        return [conversation, ...filteredPrev];
      });
    });

    // Add new WhatsApp conversations to the list when they arrive via webhook.
    const offWhatsApp = socketService.onNewWhatsAppMessage(({ conversation }) => {
      if (!conversation) return;
      setIsMockData(false);
      setConversations((prev) => {
        const filteredPrev = prev.filter((c) => !c._isMock);
        const alreadyExists = filteredPrev.some((c) => c.id === conversation.id);
        if (alreadyExists) return filteredPrev;
        return [conversation, ...filteredPrev];
      });
    });

    // Show escalation alert when AI detects negative sentiment or escalation keywords.
    const offEscalated = socketService.onConversationEscalated((event) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === event.conversationId ? { ...c, priority: 'urgent' } : c))
      );
      setEscalatedAlert((prev) =>
        prev?.conversationId === event.conversationId ? prev : event
      );
    });

    const loadAgents = async () => {
      try {
        const list = await agentService.getAgents();
        if (!cancelled) setAgents(Array.isArray(list) ? list : []);
      } catch (_err) {
        // Non-critical — assignment UI will be hidden if agents can't be loaded
      }
    };
    loadAgents();

    const loadAvailableTags = async () => {
      try {
        const tags = await tagsService.getTags();
        if (!cancelled) setAvailableTags(Array.isArray(tags) ? tags : []);
      } catch (_err) {
        // Non-critical — tags UI will be hidden if tags can't be loaded
      }
    };
    loadAvailableTags();

    return () => {
      cancelled = true;
      // Remove all socket listeners registered in this effect to prevent accumulation
      offMessage();
      offAssigned();
      offTelegram();
      offWhatsApp();
      offEscalated();
    };
  }, []);

  // Join the Socket.IO room for the selected conversation so targeted messages arrive.
  // Leave the previous room to avoid receiving messages from multiple conversations.
  useEffect(() => {
    if (!selectedConversation?.id) return;
    const tenantId = authService.getUser()?.tenantId || 'default';
    socketService.joinConversation(selectedConversation.id, tenantId);
    return () => {
      socketService.leaveConversation(selectedConversation.id);
    };
  }, [selectedConversation?.id]);

  // Load tags for the currently selected conversation.
  useEffect(() => {
    if (!selectedConversation?.id || isMockData) {
      setConversationTags([]);
      setShowTagSelector(false);
      return;
    }
    let cancelled = false;
    tagsService.getConversationTags(selectedConversation.id)
      .then((tags) => { if (!cancelled) setConversationTags(Array.isArray(tags) ? tags : []); })
      .catch(() => { if (!cancelled) setConversationTags([]); });
    return () => { cancelled = true; };
  }, [selectedConversation?.id, isMockData]);

  const handleAddTag = async (tagId) => {
    if (!selectedConversation?.id) return;
    try {
      await tagsService.addTag(selectedConversation.id, tagId);
      const tag = availableTags.find((t) => t.id === tagId);
      if (tag) setConversationTags((prev) => [...prev.filter((t) => t.id !== tagId), tag]);
    } catch (_err) {
      // Non-critical — tag chip will not appear if request fails
    }
    setShowTagSelector(false);
  };

  const handleDeleteConversation = async (e, conv) => {
    e.stopPropagation();
    if (confirmDeleteId !== conv.id) {
      setConfirmDeleteId(conv.id);
      return;
    }
    setConfirmDeleteId(null);
    try {
      await chatService.deleteConversation(conv.id);
      setConversations((prev) => prev.filter((c) => c.id !== conv.id));
      if (selectedConversation?.id === conv.id) setSelectedConversation(null);
    } catch (_err) {
      // deletion failure leaves the conversation in the list
    }
  };

  const handleRemoveTag = async (tagId) => {
    if (!selectedConversation?.id) return;
    try {
      await tagsService.removeTag(selectedConversation.id, tagId);
      setConversationTags((prev) => prev.filter((t) => t.id !== tagId));
    } catch (_err) {
      // Non-critical
    }
  };

  const loadConversations = async () => {
    setLoading(true);
    try {
      const res = await chatService.getConversations();
      const items = res?.data?.items || res?.items || [];
      if (items.length === 0) {
        setConversations(MOCK_CONVERSATIONS);
        setIsMockData(true);
      } else {
        setConversations(items);
        setIsMockData(false);
      }
    } catch (err) {
      console.error('Error loading conversations:', err);
      setConversations(MOCK_CONVERSATIONS);
      setIsMockData(true);
    } finally {
      setLoading(false);
    }
  };

  const updateConversationWithMessage = (messageData) => {
    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== messageData.conversationId) return conv;
        return {
          ...conv,
          lastMessage: messageData.message.content,
          messages: [...(conv.messages || []), messageData.message],
        };
      })
    );
    // Use functional updater so the check runs against current state, not the
    // stale closure value captured when onMessage was first registered.
    setSelectedConversation((prev) => {
      if (!prev || prev.id !== messageData.conversationId) return prev;
      return {
        ...prev,
        lastMessage: messageData.message.content,
        messages: [...(prev.messages || []), messageData.message],
      };
    });
  };

  const handleSendMessage = async () => {
    if (!messageText.trim()) { setError('El mensaje no puede estar vacío'); return; }
    if (!selectedConversation) { setError('Selecciona una conversación primero'); return; }
    // Auth is cookie-based — a 401 response from the API means the session expired
    try {
      await dispatchSendMessage(selectedConversation, messageText);
      setMessageText('');
      setError(null);
    } catch (err) {
      console.error('Error sending message:', err);
      setError(err.response?.data?.error || 'Error enviando mensaje');
    }
  };

  const handleAssignAgent = async (agentId) => {
    if (!selectedConversation) return;
    setAssigningAgent(true);
    setAssignError(null);
    try {
      const updated = await agentService.assignConversation(selectedConversation.id, agentId || null);
      const assignedAgent = agents.find((a) => a.id === agentId);
      const updatedConv = {
        ...selectedConversation,
        assignedToMember: agentId || null,
        agentName: assignedAgent?.name || null,
      };
      setSelectedConversation(updatedConv);
      setConversations((prev) =>
        prev.map((c) => (c.id === updatedConv.id ? { ...c, assignedToMember: agentId, agentName: assignedAgent?.name || null } : c))
      );
    } catch (_err) {
      setAssignError('No se pudo asignar el agente. Intenta de nuevo.');
    } finally {
      setAssigningAgent(false);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedConversation?.messages]);

  // Urgency rank: high=0, medium=1, null=2 — used to sort conversations
  const urgencyRank = (conv) => {
    const u = getResponseUrgency(conv);
    if (u === 'high')   return 0;
    if (u === 'medium') return 1;
    return 2;
  };

  const filteredConversations = conversations
    .filter((conv) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        !searchTerm ||
        (conv.name || '').toLowerCase().includes(term) ||
        (conv.contactName || '').toLowerCase().includes(term) ||
        (conv.lastMessage || '').toLowerCase().includes(term);
      const matchesStatus =
        filterStatus === 'all' || conv.status === filterStatus;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => urgencyRank(a) - urgencyRank(b));

  // Total unread count shown in the conversation list header
  const totalUnread = filteredConversations.reduce(
    (sum, conv) => sum + (typeof conv.unread === 'number' ? conv.unread : 0),
    0
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-400">{t('inbox.loading')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gray-900">
      {isMockData && showDemoBanner && (
        <DemoBanner onDismiss={() => setShowDemoBanner(false)} />
      )}

      <div className="flex flex-1 min-h-0">
        {/* Conversation list — full width on mobile when no conversation is selected */}
        <div className={`border-r border-gray-700 flex flex-col
          w-full md:w-96
          ${selectedConversation ? 'hidden md:flex' : 'flex'}
        `}>
          {/* Unread counter header */}
          {totalUnread > 0 && (
            <div className="px-4 py-2 border-b border-gray-700/50 flex items-center gap-2">
              <span className="text-xs text-gray-400">Sin leer</span>
              <span className="min-w-[22px] h-5 px-1.5 bg-red-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <EmptyStateWithCTA
                icon={MessageCircle}
                title={t('inbox.empty')}
                subtitle={t('inbox.emptyDesc')}
                ctaLabel="Conectar un canal"
                onCTA={onNavigateToSettings}
              />
            ) : (
              filteredConversations.map((conv) => {
                const meta         = getChannelMeta(conv.channel);
                const statusMeta   = STATUS_META[conv.status] || STATUS_META.open;
                const isUrgent     = conv.priority === 'urgent';
                const urgency      = getResponseUrgency(conv);
                const unreadCount  = typeof conv.unread === 'number' ? conv.unread : 0;
                const displayTimestamp = conv.timestamp || '';
                const agentLabel   = conv.agentName || '';
                return (
                  <div
                    key={conv.id}
                    onClick={() => { setSelectedConversation(conv); setConfirmDeleteId(null); }}
                    className={`relative group p-4 border-b border-gray-800 cursor-pointer transition ${
                      selectedConversation?.id === conv.id ? 'bg-gray-800' : 'hover:bg-gray-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Avatar with channel indicator dot */}
                      <div className="relative shrink-0">
                        <div className="w-11 h-11 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                          {(conv.contactAvatar || conv.name || 'U').slice(0, 2).toUpperCase()}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-gray-900 ${meta.dot}`} />
                      </div>

                      <div className="flex-1 min-w-0">
                        {/* Row 1: name + timestamp */}
                        <div className="flex items-center justify-between gap-2">
                          <h3 className={`font-semibold truncate ${unreadCount > 0 ? 'text-white' : 'text-gray-200'}`}>
                            {conv.contactName || conv.name || 'Sin nombre'}
                          </h3>
                          <span className="shrink-0 text-xs text-gray-500">{displayTimestamp}</span>
                        </div>

                        {/* Row 2: last message + unread badge */}
                        <div className="flex items-center gap-2 mt-0.5">
                          <p className={`text-sm truncate flex-1 ${unreadCount > 0 ? 'text-gray-200 font-medium' : 'text-gray-400'}`}>
                            {conv.lastMessage || 'Sin mensajes'}
                          </p>
                          {unreadCount > 0 && (
                            <span className="shrink-0 min-w-[20px] h-5 px-1.5 bg-blue-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                              {unreadCount}
                            </span>
                          )}
                        </div>

                        {/* Row 3: channel + status + response urgency + priority urgency + agent */}
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${meta.color}`}>
                            {meta.label}
                          </span>
                          <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${statusMeta.color}`}>
                            {statusMeta.label}
                          </span>
                          <ResponseUrgencyBadge urgency={urgency} />
                          {isUrgent && (
                            <span className="flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded bg-red-900/40 text-red-400 border border-red-700/50 font-medium">
                              <AlertCircle size={10} />
                              Urgente
                            </span>
                          )}
                          {/* Tag chips — show up to 2 tags to avoid row overflow */}
                          {(conv.tags || []).slice(0, 2).map((tag) => (
                            <span
                              key={tag.id || tag}
                              className="text-xs px-1.5 py-0.5 rounded font-medium"
                              style={{ backgroundColor: `${tag.color || '#6B7280'}30`, color: tag.color || '#9CA3AF', border: `1px solid ${tag.color || '#6B7280'}60` }}
                            >
                              {tag.name || tag}
                            </span>
                          ))}
                          {agentLabel && (
                            <span className="flex items-center gap-0.5 text-xs text-gray-500 ml-auto">
                              <User size={10} />
                              {agentLabel}
                            </span>
                          )}
                        </div>
                        {/* Inline delete confirmation */}
                        {confirmDeleteId === conv.id && (
                          <div className="flex items-center gap-2 mt-2" onClick={(e) => e.stopPropagation()}>
                            <span className="text-xs text-red-400">¿Eliminar conversación?</span>
                            <button
                              onClick={(e) => handleDeleteConversation(e, conv)}
                              className="text-xs px-2 py-0.5 rounded bg-red-700 hover:bg-red-600 text-white transition"
                            >
                              Sí
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(null); }}
                              className="text-xs px-2 py-0.5 rounded bg-gray-600 hover:bg-gray-500 text-white transition"
                            >
                              No
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Trash icon — visible on hover, hidden when confirm prompt is active */}
                    {!isMockData && confirmDeleteId !== conv.id && (
                      <button
                        onClick={(e) => handleDeleteConversation(e, conv)}
                        className="absolute top-3 right-3 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-900/40 text-gray-500 hover:text-red-400 transition"
                        aria-label="Eliminar conversación"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Conversation detail — full width on mobile, flex-1 on desktop */}
        {selectedConversation ? (
          <div className="flex-1 flex flex-col bg-gray-800 w-full">
            <div className="p-4 border-b border-gray-700 flex items-center gap-3">
              {/* Back button — visible only on mobile to return to the conversation list */}
              <button
                onClick={() => setSelectedConversation(null)}
                className="md:hidden p-1.5 rounded-lg hover:bg-gray-700 text-gray-400 hover:text-white transition shrink-0"
                aria-label="Volver a conversaciones"
              >
                <ArrowLeft size={18} />
              </button>
              <div className="relative shrink-0">
                <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                  {(selectedConversation.contactAvatar || selectedConversation.name || 'U').slice(0, 2).toUpperCase()}
                </div>
                <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-gray-800 ${getChannelMeta(selectedConversation.channel).dot}`} />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-white font-semibold truncate">{selectedConversation.contactName || selectedConversation.name}</h2>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getChannelMeta(selectedConversation.channel).color}`}>
                  {getChannelMeta(selectedConversation.channel).label}
                </span>
              </div>
              {/* Agent assignment selector */}
              {agents.length > 0 && !isMockData && (
                <div className="shrink-0 flex flex-col items-end gap-1">
                  <label className="flex items-center gap-1 text-xs text-gray-400">
                    <UserCheck size={12} />
                    Agente
                  </label>
                  <select
                    value={selectedConversation.assignedToMember || ''}
                    onChange={(e) => handleAssignAgent(e.target.value || null)}
                    disabled={assigningAgent}
                    className="bg-gray-700 border border-gray-600 text-white text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:border-blue-500 transition disabled:opacity-50 min-w-[120px]"
                  >
                    <option value="">Sin asignar</option>
                    {agents.map((agent) => (
                      <option key={agent.id} value={agent.id}>{agent.name}</option>
                    ))}
                  </select>
                  {assignError && <p className="text-red-400 text-xs">{assignError}</p>}
                </div>
              )}
            </div>

            {escalatedAlert?.conversationId === selectedConversation.id && (
              <div className="mx-4 mt-3 p-3 bg-orange-900/40 border border-orange-700/50 rounded-lg flex items-center gap-2 text-orange-300 text-sm">
                <AlertTriangle size={16} className="shrink-0" />
                <span className="flex-1">Esta conversación requiere atención de un agente. {escalatedAlert.reason ? `Motivo: ${escalatedAlert.reason}` : ''}</span>
                <button onClick={() => setEscalatedAlert(null)} className="text-orange-400 hover:text-orange-200 transition">
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Tags panel — only shown for real (non-mock) conversations */}
            {!isMockData && availableTags.length > 0 && (
              <div className="mx-4 mt-2 flex items-center gap-2 flex-wrap relative">
                <Tag size={14} className="text-gray-500 shrink-0" />
                {conversationTags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{ backgroundColor: `${tag.color}30`, color: tag.color, border: `1px solid ${tag.color}60` }}
                  >
                    {tag.name}
                    <button onClick={() => handleRemoveTag(tag.id)} className="hover:opacity-70 transition" aria-label={`Quitar tag ${tag.name}`}>
                      <X size={10} />
                    </button>
                  </span>
                ))}
                <button
                  onClick={() => setShowTagSelector((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-gray-700 hover:bg-gray-600 text-gray-400 transition"
                  aria-label="Agregar tag"
                >
                  <Plus size={10} />
                  Tag
                </button>
                {showTagSelector && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowTagSelector(false)} aria-hidden="true" />
                    <div className="absolute left-0 top-full mt-1 w-48 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-40 overflow-hidden">
                      {availableTags
                        .filter((t) => !conversationTags.some((ct) => ct.id === t.id))
                        .map((tag) => (
                          <button
                            key={tag.id}
                            onClick={() => handleAddTag(tag.id)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-700 transition text-left"
                          >
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                            <span className="text-gray-300">{tag.name}</span>
                          </button>
                        ))}
                      {availableTags.filter((t) => !conversationTags.some((ct) => ct.id === t.id)).length === 0 && (
                        <p className="px-3 py-2 text-xs text-gray-500">Todos los tags asignados</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {selectedConversation.messages?.length > 0 ? (
                selectedConversation.messages.map((msg) => (
                  <div key={msg.id} className={`flex ${msg.senderId === 'agent' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`rounded-2xl px-4 py-2 max-w-xs shadow-sm ${
                      msg.senderId === 'agent'
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : msg.senderId === 'ai' || msg.senderId === 'system'
                          ? 'bg-purple-900/60 border border-purple-700/50 text-purple-100 rounded-bl-sm'
                          : 'bg-gray-700 text-gray-100 rounded-bl-sm'
                    }`}>
                      {(msg.senderId === 'ai' || msg.senderId === 'system') && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-blue-900/60 border border-blue-700/50 text-blue-300 font-medium mb-1">
                          <Brain size={10} />
                          IA
                        </span>
                      )}
                      <p className="text-sm">{msg.content}</p>
                      <p className="text-xs mt-1 opacity-60 text-right">
                        {formatTime(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  <p>{t('inbox.noMessages')}</p>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-4 border-t border-gray-700">
              {isMockData && (
                <p className="text-xs text-blue-400/70 mb-2">Conversación de demostración — conecta un canal real para responder.</p>
              )}
              {error && <p className="text-red-400 text-sm mb-2">{error}</p>}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !isMockData && handleSendMessage()}
                  placeholder={
                    isMockData
                      ? 'Conecta un canal para responder...'
                      : `${t('inbox.replyVia')} ${getChannelMeta(selectedConversation.channel).label}...`
                  }
                  disabled={isMockData}
                  className="flex-1 bg-gray-700 text-white placeholder-gray-500 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-500 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!messageText.trim() || isMockData}
                  className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 text-white rounded-xl px-4 py-2.5 transition"
                >
                  <Send size={18} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <EmptyStateWithCTA
            icon={MessageCircle}
            title={t('inbox.select')}
            subtitle="Haz clic en una conversación de la lista para responder."
          />
        )}
      </div>
    </div>
  );
}
