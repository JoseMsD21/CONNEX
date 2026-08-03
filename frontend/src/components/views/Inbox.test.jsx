// Basic render tests for the Inbox component.
// The component depends on many external services and Socket.IO, so all
// external modules are mocked to isolate the component under test.
import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

// jsdom does not implement scrollIntoView — Inbox.jsx calls it on the
// messages-end anchor whenever a conversation with messages is selected.
Element.prototype.scrollIntoView = vi.fn();

// ---------------------------------------------------------------------------
// Module mocks — must be declared before the component import so Vitest can
// hoist them. Each mock returns only the surface the component actually uses.
// ---------------------------------------------------------------------------

vi.mock('../../services/socketService', () => ({
  socketService: {
    connect: vi.fn(),
    disconnect: vi.fn(),
    joinConversation: vi.fn(),
    leaveConversation: vi.fn(),
    // Each "on*" handler returns an unsubscribe function
    onMessage: vi.fn(() => vi.fn()),
    onNewWhatsAppMessage: vi.fn(() => vi.fn()),
    onNewTelegramMessage: vi.fn(() => vi.fn()),
    onConversationAssigned: vi.fn(() => vi.fn()),
    onAgentStatusChanged: vi.fn(() => vi.fn()),
    onConversationEscalated: vi.fn(() => vi.fn()),
  },
}));

// getConversations default: resolves with an empty list.
// Individual tests override it via mockResolvedValueOnce.
const mockGetConversations = vi.fn().mockResolvedValue({ items: [] });

// chatService.js exports both a default export and a named export
// (`export { chatService }; export default chatService;`), so the mock must
// mirror that shape — Inbox.jsx imports it as a default import.
vi.mock('../../services/chatService', () => {
  const chatServiceMock = {
    getConversations: (...args) => mockGetConversations(...args),
    getConversationById: vi.fn(),
    sendMessage: vi.fn(),
    deleteConversation: vi.fn(),
    updateBuiltinStatus: vi.fn(),
  };
  return { chatService: chatServiceMock, default: chatServiceMock };
});

vi.mock('../../services/authService', () => ({
  default: {
    getUser: vi.fn().mockReturnValue({
      id: 'test-user',
      email: 'test@test.com',
      role: 'admin',
    }),
    isAuthenticated: vi.fn().mockReturnValue(true),
  },
}));

const mockTransformDraft = vi.fn().mockResolvedValue({ transformedText: null, throttled: false });

vi.mock('../../services/aiSuggestionsService', () => ({
  default: {
    getSuggestions: vi.fn().mockResolvedValue({ suggestions: [] }),
    transformDraft: (...args) => mockTransformDraft(...args),
  },
}));

vi.mock('../../services/agentService', () => ({
  default: {
    getAgents: vi.fn().mockResolvedValue([]),
    assignConversation: vi.fn(),
  },
}));

vi.mock('../../services/tagsService', () => ({
  default: {
    getTags: vi.fn().mockResolvedValue([]),
    getConversationTags: vi.fn().mockResolvedValue([]),
    addTag: vi.fn(),
    removeTag: vi.fn(),
  },
}));

vi.mock('../../services/quickRepliesService', () => ({
  default: {
    getAll: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../../services/conversationStatusesService', () => ({
  default: {
    getAll: vi.fn().mockResolvedValue([]),
    updateConversationStatus: vi.fn(),
  },
}));

vi.mock('../../services/telegramService', () => ({
  default: {
    sendReply: vi.fn(),
  },
}));

vi.mock('../../services/whatsappService', () => ({
  default: {
    sendReply: vi.fn(),
  },
}));

// SettingsContext wrapper — the component calls useSettings() and expects
// t(), formatTime(), etc. to be functions. We provide a minimal stub.
vi.mock('../../context/SettingsContext', () => ({
  useSettings: vi.fn(() => ({
    t: (key) => key,
    formatTime: () => '',
    settings: { language: 'es', timezone: 'America/Bogota' },
    saveSettings: vi.fn(),
  })),
}));

// ---------------------------------------------------------------------------
// Component import — placed after vi.mock calls so mocks are in effect
// ---------------------------------------------------------------------------
import Inbox from './Inbox';
// UX-APP-08 — Inbox's bulk-action toasts (success/warning/error) call
// useToast(), which throws outside a ToastProvider. Real usage always mounts
// Inbox under App.jsx's <ToastProvider>, so the test render must match that.
import { ToastProvider } from '../../hooks/useToast';
// UX-APP-08 — imported (already mocked by vi.mock above) so bulk-action
// tests can control per-id resolve/reject behavior and inspect call args.
import agentService from '../../services/agentService';

// ---------------------------------------------------------------------------
// Helper — renders Inbox with the minimum required props
// ---------------------------------------------------------------------------
function renderInbox(props = {}) {
  return render(
    <ToastProvider>
      <Inbox
        searchTerm=""
        filterStatus="all"
        onNavigateToSettings={vi.fn()}
        {...props}
      />
    </ToastProvider>
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Inbox component', () => {
  beforeEach(() => {
    // Reset call history but keep the default resolved value
    mockGetConversations.mockClear();
    mockGetConversations.mockResolvedValue({ items: [] });
  });

  test('mounts without throwing an exception', () => {
    // If render throws, this test fails automatically
    expect(() => renderInbox()).not.toThrow();
  });

  test('shows a loading indicator while conversations are being fetched', () => {
    // Replace default with a promise that never resolves so loading stays true
    mockGetConversations.mockReturnValue(new Promise(() => {}));

    renderInbox();

    // While loading, Inbox renders the row skeleton instead of the old
    // plain-text indicator (VISUAL-05 — Loading States Expresivos).
    expect(screen.getByTestId('inbox-skeleton')).toBeInTheDocument();
  });

  test('shows the filter tabs after conversations load', async () => {
    // Default mock already resolves with empty items
    renderInbox();

    // Wait for async loading to complete (skeleton disappears)
    await waitFor(() => {
      expect(screen.queryByTestId('inbox-skeleton')).not.toBeInTheDocument();
    });

    // Filter tab labels are hard-coded component constants.
    // "Todas" button includes a count badge so its accessible name becomes
    // "Todas(N)" — use a regex to match the prefix regardless of the count.
    // "Sin asignar" appears both as a tab button and inside mock conversation
    // rows (agent label), so we assert on the text content directly using
    // getAllByRole and verify at least one button with that label exists.
    expect(screen.getByRole('button', { name: /^Todas/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Mis casos/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Sin asignar/ })).toBeInTheDocument();
  });

  test('renders the demo banner when the API returns an empty list', async () => {
    // An empty items array triggers the fallback to MOCK_CONVERSATIONS
    renderInbox();

    await waitFor(() => {
      expect(screen.queryByTestId('inbox-skeleton')).not.toBeInTheDocument();
    });

    // When mock data is displayed the DemoBanner is rendered
    expect(screen.getByText(/Vista de demostración/i)).toBeInTheDocument();
  });

  // AUDIT-MEDIO-02 — a failed load must never fail silently: the user needs a
  // visible banner explaining what happened plus a way to retry, regardless
  // of whether a conversation is selected.
  test('shows an error banner with a retry button when loading conversations fails', async () => {
    mockGetConversations.mockRejectedValueOnce(new Error('Network down'));

    renderInbox();

    await waitFor(() => {
      expect(screen.queryByTestId('inbox-skeleton')).not.toBeInTheDocument();
    });

    expect(screen.getByText(/No se pudieron cargar las conversaciones/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  test('clicking "Reintentar" re-fetches conversations and clears the error banner on success', async () => {
    mockGetConversations.mockRejectedValueOnce(new Error('Network down'));

    renderInbox();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    });

    const retriedConversation = {
      id: 'conv-retry-1',
      contactName: 'Cliente Retry',
      lastMessage: 'Hola, necesito ayuda',
      channel: 'whatsapp',
      status: 'open',
      messages: [],
      unread: 0,
    };
    // mockResolvedValue (not "Once") because Inbox.jsx's mount effect and its
    // activeFilter effect both call loadConversations once each on initial
    // render — the retry click is the call that matters, and every call
    // after it should keep resolving successfully.
    mockGetConversations.mockResolvedValue({ items: [retriedConversation], total: 1 });
    const callsBeforeRetry = mockGetConversations.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => {
      expect(screen.queryByText(/No se pudieron cargar las conversaciones/i)).not.toBeInTheDocument();
    });
    expect(screen.getByText('Cliente Retry')).toBeInTheDocument();
    expect(mockGetConversations.mock.calls.length).toBeGreaterThan(callsBeforeRetry);
  });

  // COMP-04 — AI draft transform toolbar (change tone / translate / fix grammar / simplify)
  describe('AI draft transform toolbar', () => {
    const realConversation = {
      id: 'conv-transform-1',
      contactName: 'Cliente Transform',
      lastMessage: 'Hola, necesito ayuda',
      channel: 'whatsapp',
      status: 'open',
      messages: [{ senderId: 'client-1', content: 'Hola, necesito ayuda', createdAt: new Date().toISOString() }],
      unread: 0,
    };

    // Selects the real (non-mock) conversation and returns its composer input.
    async function selectConversationAndGetInput() {
      mockGetConversations.mockResolvedValue({ items: [realConversation], total: 1 });
      renderInbox();
      await waitFor(() => {
        expect(screen.queryByTestId('inbox-skeleton')).not.toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Cliente Transform'));
      return screen.getByRole('textbox');
    }

    beforeEach(() => {
      mockTransformDraft.mockClear();
      mockTransformDraft.mockResolvedValue({ transformedText: null, throttled: false });
    });

    test('does not show the toolbar when the composer draft is empty', async () => {
      await selectConversationAndGetInput();

      expect(screen.queryByRole('button', { name: 'Cambiar tono' })).not.toBeInTheDocument();
    });

    test('shows the toolbar once the composer has text', async () => {
      const input = await selectConversationAndGetInput();

      fireEvent.change(input, { target: { value: 'Borrador de prueba' } });

      expect(screen.getByRole('button', { name: 'Cambiar tono' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Traducir' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Corregir gramática' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Simplificar' })).toBeInTheDocument();
    });

    test('clicking a toolbar button calls the service with the correct transformType and replaces the draft', async () => {
      mockTransformDraft.mockResolvedValueOnce({ transformedText: 'Borrador traducido', throttled: false });
      const input = await selectConversationAndGetInput();

      fireEvent.change(input, { target: { value: 'Borrador original' } });
      fireEvent.click(screen.getByRole('button', { name: 'Traducir' }));

      await waitFor(() => {
        expect(input).toHaveValue('Borrador traducido');
      });
      expect(mockTransformDraft).toHaveBeenCalledWith('Borrador original', 'translate');
    });

    test('does not replace the draft when the endpoint returns a null transformedText', async () => {
      mockTransformDraft.mockResolvedValueOnce({ transformedText: null, throttled: false });
      const input = await selectConversationAndGetInput();

      fireEvent.change(input, { target: { value: 'Borrador sin cambios' } });
      fireEvent.click(screen.getByRole('button', { name: 'Simplificar' }));

      await waitFor(() => {
        expect(mockTransformDraft).toHaveBeenCalledWith('Borrador sin cambios', 'simplify');
      });
      expect(input).toHaveValue('Borrador sin cambios');
    });
  });

  // UX-APP-08 — Inbox bulk actions (checkbox selection, SelectionHeader,
  // BulkActionBar, Promise.allSettled partial-success handling)
  describe('Bulk actions', () => {
    const conversationA = {
      id: 'conv-bulk-a',
      contactName: 'Cliente A',
      lastMessage: 'Mensaje A',
      channel: 'whatsapp',
      status: 'open',
      messages: [],
      unread: 0,
    };
    const conversationB = {
      id: 'conv-bulk-b',
      contactName: 'Cliente B',
      lastMessage: 'Mensaje B',
      channel: 'telegram',
      status: 'open',
      messages: [],
      unread: 0,
    };

    beforeEach(() => {
      mockGetConversations.mockResolvedValue({ items: [conversationA, conversationB], total: 2 });
      agentService.getAgents.mockResolvedValue([]);
      agentService.assignConversation.mockReset();
    });

    // Loads the list (2 real conversations) and returns their row checkboxes.
    async function renderInboxWithTwoConversations() {
      renderInbox();
      await waitFor(() => {
        expect(screen.queryByTestId('inbox-skeleton')).not.toBeInTheDocument();
      });
      return {
        checkboxA: screen.getByRole('checkbox', { name: 'Seleccionar conversación con Cliente A' }),
        checkboxB: screen.getByRole('checkbox', { name: 'Seleccionar conversación con Cliente B' }),
      };
    }

    test('clicking a row checkbox selects it without opening the conversation', async () => {
      const { checkboxA } = await renderInboxWithTwoConversations();

      fireEvent.click(checkboxA);

      // Selecting the checkbox must not open the detail pane — the mobile
      // "Volver a conversaciones" back button only renders once a
      // conversation is open, so its absence proves the click didn't bubble.
      expect(checkboxA).toBeChecked();
      expect(screen.queryByRole('button', { name: 'Volver a conversaciones' })).not.toBeInTheDocument();
    });

    test('"select all" checkbox becomes indeterminate with a partial selection', async () => {
      const { checkboxA } = await renderInboxWithTwoConversations();
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Seleccionar todas las conversaciones visibles' });

      fireEvent.click(checkboxA);

      expect(selectAllCheckbox.indeterminate).toBe(true);
      expect(selectAllCheckbox).not.toBeChecked();
      expect(selectAllCheckbox).toHaveAttribute('aria-checked', 'mixed');
    });

    test('partial success on bulk assign leaves selectedIds reduced to exactly the failed conversation', async () => {
      agentService.getAgents.mockResolvedValue([{ id: 'agent-1', name: 'Agente Uno' }]);
      agentService.assignConversation.mockImplementation((conversationId) =>
        conversationId === conversationA.id
          ? Promise.resolve({})
          : Promise.reject(new Error('assign failed'))
      );
      const { checkboxA, checkboxB } = await renderInboxWithTwoConversations();

      fireEvent.click(checkboxA);
      fireEvent.click(checkboxB);
      fireEvent.click(await screen.findByRole('button', { name: 'Asignar conversaciones seleccionadas' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Agente Uno' }));

      // conv-a succeeded (deselected automatically), conv-b failed (stays
      // selected for retry) — the exact partial-success rule from the spec.
      await waitFor(() => {
        expect(screen.getByRole('checkbox', { name: 'Seleccionar conversación con Cliente A' })).not.toBeChecked();
      });
      expect(screen.getByRole('checkbox', { name: 'Seleccionar conversación con Cliente B' })).toBeChecked();
      expect(agentService.assignConversation).toHaveBeenCalledWith(conversationA.id, 'agent-1');
      expect(agentService.assignConversation).toHaveBeenCalledWith(conversationB.id, 'agent-1');
    });

    test('selection is preserved by id when the filter tab changes', async () => {
      const { checkboxA } = await renderInboxWithTwoConversations();

      fireEvent.click(checkboxA);
      expect(screen.getByText(/1 conversación seleccionada/)).toBeInTheDocument();

      // Switching tabs re-fetches the list (mock keeps returning the same 2
      // items regardless of filter) — the selection Set itself must survive
      // the fetch/re-render untouched, per the spec's explicit rule.
      fireEvent.click(screen.getByRole('button', { name: /^Mis casos/ }));

      await waitFor(() => {
        expect(screen.getByRole('checkbox', { name: 'Seleccionar conversación con Cliente A' })).toBeChecked();
      });
    });
  });
});
