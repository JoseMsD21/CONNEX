// Tests for KnowledgeBaseTraining.jsx (trainable KB UI, extended with
// COMP-01 structured actions per agent).
// Covers: documents CRUD (add/delete), agents CRUD (create/edit/delete),
// the always-visible agents info banner, char-limit blocking the Guardar
// button, and 400/404/500 error handling for both tabs.
import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';

// ---------------------------------------------------------------------------
// Module mocks — declared before the component import so Vitest can hoist them.
// ---------------------------------------------------------------------------

const mockListDocuments  = vi.fn();
const mockAddDocument    = vi.fn();
const mockDeleteDocument = vi.fn();
const mockListAgents     = vi.fn();
const mockCreateAgent    = vi.fn();
const mockUpdateAgent    = vi.fn();
const mockDeleteAgent    = vi.fn();
const mockListWebsiteSources  = vi.fn();
const mockCreateWebsiteSource = vi.fn();
const mockDeleteWebsiteSource = vi.fn();

vi.mock('../../services/knowledgeBaseTrainingService', () => ({
  kbDocumentsService: {
    listDocuments:  (...args) => mockListDocuments(...args),
    addDocument:    (...args) => mockAddDocument(...args),
    deleteDocument: (...args) => mockDeleteDocument(...args),
  },
  kbAgentsService: {
    listAgents:  (...args) => mockListAgents(...args),
    createAgent: (...args) => mockCreateAgent(...args),
    updateAgent: (...args) => mockUpdateAgent(...args),
    deleteAgent: (...args) => mockDeleteAgent(...args),
  },
  kbWebsiteSourcesService: {
    listWebsiteSources:  (...args) => mockListWebsiteSources(...args),
    createWebsiteSource: (...args) => mockCreateWebsiteSource(...args),
    deleteWebsiteSource: (...args) => mockDeleteWebsiteSource(...args),
  },
}));

const mockToastSuccess = vi.fn();
const mockToastError   = vi.fn();
const mockToastInfo    = vi.fn();
vi.mock('../../hooks/useToast', () => ({
  useToast: () => ({
    toast: { success: mockToastSuccess, error: mockToastError, info: mockToastInfo },
  }),
}));

// ---------------------------------------------------------------------------
// Component import — placed after vi.mock calls so mocks are in effect
// ---------------------------------------------------------------------------
import KnowledgeBaseTraining from './KnowledgeBaseTraining';

const SAMPLE_DOCUMENT = {
  id: 'doc-1',
  title: 'Política de devoluciones',
  sourceType: 'text',
  sourceUrl: null,
  createdAt: '2026-07-01T10:00:00.000Z',
  chunkCount: 3,
};

const SAMPLE_AGENT = {
  id: 'agent-1',
  name: 'Soporte Técnico',
  systemPrompt: 'Eres un experto en soporte técnico.',
  isActive: false,
  createdAt: '2026-07-01T10:00:00.000Z',
  // Deliberately omits `actions` — exercises AgentActionsEditor's defensive
  // fallback to 5 disabled/empty rows when an agent object predates COMP-01.
};

// COMP-01: the 5 fixed action rows, all disabled/empty — what AgentFormModal
// submits when the user never touches the "Acciones automáticas" section.
const DEFAULT_ACTIONS_PAYLOAD = [
  { actionType: 'close_conversation', isEnabled: false, instructions: null },
  { actionType: 'assign_to_agent', isEnabled: false, instructions: null },
  { actionType: 'update_lifecycle', isEnabled: false, instructions: null },
  { actionType: 'update_tags', isEnabled: false, instructions: null },
  { actionType: 'add_internal_comment', isEnabled: false, instructions: null },
];

function make400Error(message) {
  const err = new Error('Bad Request');
  err.response = { status: 400, data: { error: message } };
  return err;
}

function make404Error(message) {
  const err = new Error('Not Found');
  err.response = { status: 404, data: { error: message } };
  return err;
}

function make500Error() {
  const err = new Error('Internal Server Error');
  err.response = { status: 500, data: { error: 'Error interno' } };
  return err;
}

beforeEach(() => {
  mockListDocuments.mockReset();
  mockAddDocument.mockReset();
  mockDeleteDocument.mockReset();
  mockListAgents.mockReset();
  mockCreateAgent.mockReset();
  mockUpdateAgent.mockReset();
  mockDeleteAgent.mockReset();
  mockListWebsiteSources.mockReset();
  mockCreateWebsiteSource.mockReset();
  mockDeleteWebsiteSource.mockReset();
  mockToastSuccess.mockReset();
  mockToastError.mockReset();
  mockToastInfo.mockReset();

  mockListDocuments.mockResolvedValue({ documents: [SAMPLE_DOCUMENT], total: 1 });
  mockListAgents.mockResolvedValue({ agents: [SAMPLE_AGENT], total: 1 });
  mockListWebsiteSources.mockResolvedValue({ sources: [], total: 0 });
});

// ---------------------------------------------------------------------------
// Info banner — must always render, in every state, on the Agentes IA tab
// ---------------------------------------------------------------------------

describe('KnowledgeBaseTraining — agents info banner', () => {
  test('is visible on the happy path', async () => {
    render(<KnowledgeBaseTraining />);
    fireEvent.click(screen.getByRole('button', { name: 'Agentes IA' }));
    expect(screen.getByText(/solo un agente puede estar activo a la vez/i)).toBeInTheDocument();
    await waitFor(() => screen.getByText('Soporte Técnico'));
  });

  test('is visible while agents are still loading', () => {
    mockListAgents.mockReturnValue(new Promise(() => {})); // never resolves
    render(<KnowledgeBaseTraining />);
    fireEvent.click(screen.getByRole('button', { name: 'Agentes IA' }));
    expect(screen.getByText(/solo un agente puede estar activo a la vez/i)).toBeInTheDocument();
  });

  test('is visible when the agents list fails to load', async () => {
    mockListAgents.mockRejectedValue(new Error('network down'));
    render(<KnowledgeBaseTraining />);
    fireEvent.click(screen.getByRole('button', { name: 'Agentes IA' }));
    await waitFor(() => screen.getByText('No se pudieron cargar los agentes IA.'));
    expect(screen.getByText(/solo un agente puede estar activo a la vez/i)).toBeInTheDocument();
  });

  test('is visible when there are no agents (empty state)', async () => {
    mockListAgents.mockResolvedValue({ agents: [], total: 0 });
    render(<KnowledgeBaseTraining />);
    fireEvent.click(screen.getByRole('button', { name: 'Agentes IA' }));
    await waitFor(() => screen.getByText('Sin agentes IA todavía'));
    expect(screen.getByText(/solo un agente puede estar activo a la vez/i)).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Documents tab — happy path CRUD
// ---------------------------------------------------------------------------

describe('KnowledgeBaseTraining — documents tab', () => {
  test('lists documents with their real chunkCount', async () => {
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Política de devoluciones'));
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Texto')).toBeInTheDocument();
  });

  test('adding a document closes the modal, shows the new row and a success toast', async () => {
    mockListDocuments.mockResolvedValueOnce({ documents: [], total: 0 });
    mockAddDocument.mockResolvedValue({
      id: 'doc-2', title: 'FAQ envíos', sourceType: 'text', sourceUrl: null,
      createdAt: '2026-07-05T10:00:00.000Z', chunkCount: 2,
    });

    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin documentos de entrenamiento'));

    // Both the header button and the empty-state CTA share the same label —
    // either one opens the same modal, so the first match is enough here.
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar documento' })[0]);
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'FAQ envíos' } });
    fireEvent.change(screen.getByLabelText('Contenido'), { target: { value: 'Los envíos tardan 3 días.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(mockAddDocument).toHaveBeenCalledWith({
        title: 'FAQ envíos', sourceType: 'text', content: 'Los envíos tardan 3 días.',
      });
    });
    await waitFor(() => screen.getByText('FAQ envíos'));
    expect(screen.getByText('2')).toBeInTheDocument(); // real chunkCount from the POST response
    expect(mockToastSuccess).toHaveBeenCalledWith('Documento agregado — ya disponible para el Asistente IA.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('deleting a document opens ConfirmModal, then removes the row on confirm', async () => {
    mockDeleteDocument.mockResolvedValue();
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Política de devoluciones'));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar documento Política de devoluciones' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(mockDeleteDocument).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(mockDeleteDocument).toHaveBeenCalledWith('doc-1'));
    await waitFor(() => expect(screen.queryByText('Política de devoluciones')).not.toBeInTheDocument());
    expect(mockToastSuccess).toHaveBeenCalledWith('Documento eliminado correctamente.');
  });

  test('a 404 on delete removes the row and shows an info toast, not an error', async () => {
    mockDeleteDocument.mockRejectedValue(make404Error('Documento no encontrado'));
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Política de devoluciones'));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar documento Política de devoluciones' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(screen.queryByText('Política de devoluciones')).not.toBeInTheDocument());
    expect(mockToastInfo).toHaveBeenCalledWith('Este documento ya fue eliminado.');
    expect(mockToastError).not.toHaveBeenCalled();
  });

  test('a 500 on delete keeps the row and shows an error toast', async () => {
    mockDeleteDocument.mockRejectedValue(make500Error());
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Política de devoluciones'));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar documento Política de devoluciones' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('No se pudo eliminar el documento.'));
    expect(screen.getByText('Política de devoluciones')).toBeInTheDocument();
  });

  test('the Guardar button is disabled once the title exceeds its 200-char limit', async () => {
    mockListDocuments.mockResolvedValueOnce({ documents: [], total: 0 });
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin documentos de entrenamiento'));

    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar documento' })[0]);
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'a'.repeat(201) } });
    fireEvent.change(screen.getByLabelText('Contenido'), { target: { value: 'contenido válido' } });

    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(mockAddDocument).not.toHaveBeenCalled();
  });

  test('a 400 error renders under the title field, keeps the modal open and preserves input', async () => {
    mockListDocuments.mockResolvedValueOnce({ documents: [], total: 0 });
    mockAddDocument.mockRejectedValue(make400Error('El campo title es obligatorio'));

    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin documentos de entrenamiento'));

    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar documento' })[0]);
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'FAQ envíos' } });
    fireEvent.change(screen.getByLabelText('Contenido'), { target: { value: 'Los envíos tardan 3 días.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => screen.getByText('El campo title es obligatorio'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('FAQ envíos');
  });

  test('a 500/network error on add shows a retryable banner inside the modal', async () => {
    mockListDocuments.mockResolvedValueOnce({ documents: [], total: 0 });
    mockAddDocument.mockRejectedValueOnce(make500Error());
    mockAddDocument.mockResolvedValueOnce({
      id: 'doc-3', title: 'FAQ envíos', sourceType: 'text', sourceUrl: null,
      createdAt: '2026-07-05T10:00:00.000Z', chunkCount: 1,
    });

    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin documentos de entrenamiento'));

    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar documento' })[0]);
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'FAQ envíos' } });
    fireEvent.change(screen.getByLabelText('Contenido'), { target: { value: 'Los envíos tardan 3 días.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => screen.getByRole('button', { name: 'Reintentar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(mockAddDocument).toHaveBeenCalledTimes(2));
    await waitFor(() => screen.getByText('FAQ envíos'));
  });
});

// ---------------------------------------------------------------------------
// Website sources section (COMP-02) — lives inside the documents tab
// ---------------------------------------------------------------------------

const SAMPLE_WEBSITE_SOURCE = {
  id: 'src-1',
  tenantId: 'tenant-1',
  sourceUrl: 'https://miempresa.com',
  maxDepth: 3,
  includeGlobs: [],
  excludeGlobs: [],
  resyncSchedule: 'never',
  status: 'completed',
  jobId: 'job-1',
  lastError: null,
  lastSyncedAt: '2026-07-05T10:00:00.000Z',
  pagesIndexed: 12,
  createdAt: '2026-07-01T10:00:00.000Z',
  updatedAt: '2026-07-05T10:00:00.000Z',
};

describe('KnowledgeBaseTraining — website sources section', () => {
  test('lists a website source with its status badge and pages indexed', async () => {
    mockListWebsiteSources.mockResolvedValue({ sources: [SAMPLE_WEBSITE_SOURCE], total: 1 });
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('https://miempresa.com'));
    expect(screen.getByText('Completado')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  test('a failed source shows the red badge with lastError as a tooltip', async () => {
    mockListWebsiteSources.mockResolvedValue({
      sources: [{ ...SAMPLE_WEBSITE_SOURCE, id: 'src-4', sourceUrl: 'https://roto.com', status: 'failed', lastError: 'Timeout al conectar con el sitio' }],
      total: 1,
    });
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('https://roto.com'));
    expect(screen.getByText('Fallido')).toHaveAttribute('title', 'Timeout al conectar con el sitio');
  });

  test('the empty state CTA opens the modal pre-set to website mode, hiding Título/Contenido', async () => {
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin fuentes de sitio web'));

    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar fuente de sitio web' })[0]);

    expect(screen.getByText('Agregar fuente de sitio web', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getByLabelText('URL del sitio')).toBeInTheDocument();
    expect(screen.queryByLabelText('Título')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Contenido')).not.toBeInTheDocument();
  });

  test('the Guardar button is disabled while sourceUrl is empty in website mode', async () => {
    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin fuentes de sitio web'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar fuente de sitio web' })[0]);

    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(mockCreateWebsiteSource).not.toHaveBeenCalled();
  });

  test('adding a website source with default settings sends the expected payload and shows a success toast', async () => {
    mockCreateWebsiteSource.mockResolvedValue({
      ...SAMPLE_WEBSITE_SOURCE, id: 'src-2', status: 'pending', lastSyncedAt: null, pagesIndexed: 0,
    });

    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin fuentes de sitio web'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar fuente de sitio web' })[0]);

    fireEvent.change(screen.getByLabelText('URL del sitio'), { target: { value: 'https://miempresa.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(mockCreateWebsiteSource).toHaveBeenCalledWith({
        sourceUrl: 'https://miempresa.com',
        maxDepth: 3,
        includeGlobs: [],
        excludeGlobs: [],
        resyncSchedule: 'never',
      });
    });
    await waitFor(() => screen.getByText('https://miempresa.com'));
    expect(mockToastSuccess).toHaveBeenCalledWith('Fuente de sitio web agregada — el rastreo comenzará en breve.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('comma-separated glob patterns are converted to trimmed arrays on submit', async () => {
    mockCreateWebsiteSource.mockResolvedValue({
      ...SAMPLE_WEBSITE_SOURCE, id: 'src-3', maxDepth: 5,
      includeGlobs: ['/blog/*', '/docs/*'], excludeGlobs: ['/admin/*'], resyncSchedule: 'weekly',
      status: 'pending', lastSyncedAt: null, pagesIndexed: 0,
    });

    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin fuentes de sitio web'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar fuente de sitio web' })[0]);

    fireEvent.change(screen.getByLabelText('URL del sitio'), { target: { value: 'https://miempresa.com' } });
    fireEvent.change(screen.getByLabelText('Profundidad máxima de rastreo'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Incluir patrones (opcional)'), { target: { value: ' /blog/*, /docs/* ' } });
    fireEvent.change(screen.getByLabelText('Excluir patrones (opcional)'), { target: { value: '/admin/*' } });
    fireEvent.change(screen.getByLabelText('Resincronización'), { target: { value: 'weekly' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(mockCreateWebsiteSource).toHaveBeenCalledWith({
        sourceUrl: 'https://miempresa.com',
        maxDepth: 5,
        includeGlobs: ['/blog/*', '/docs/*'],
        excludeGlobs: ['/admin/*'],
        resyncSchedule: 'weekly',
      });
    });
  });

  test('a 400 error on adding a website source renders under the sourceUrl field and keeps input', async () => {
    mockCreateWebsiteSource.mockRejectedValue(make400Error('El campo sourceUrl es obligatorio'));

    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('Sin fuentes de sitio web'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar fuente de sitio web' })[0]);

    fireEvent.change(screen.getByLabelText('URL del sitio'), { target: { value: 'https://miempresa.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => screen.getByText('El campo sourceUrl es obligatorio'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('URL del sitio')).toHaveValue('https://miempresa.com');
  });

  test('deleting a website source opens ConfirmModal, then removes the row on confirm', async () => {
    mockListWebsiteSources.mockResolvedValue({ sources: [SAMPLE_WEBSITE_SOURCE], total: 1 });
    mockDeleteWebsiteSource.mockResolvedValue();

    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('https://miempresa.com'));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar fuente de sitio web https://miempresa.com' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(mockDeleteWebsiteSource).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(mockDeleteWebsiteSource).toHaveBeenCalledWith('src-1'));
    await waitFor(() => expect(screen.queryByText('https://miempresa.com')).not.toBeInTheDocument());
    expect(mockToastSuccess).toHaveBeenCalledWith('Fuente de sitio web eliminada correctamente.');
  });

  test('a 404 on delete removes the row and shows an info toast, not an error', async () => {
    mockListWebsiteSources.mockResolvedValue({ sources: [SAMPLE_WEBSITE_SOURCE], total: 1 });
    mockDeleteWebsiteSource.mockRejectedValue(make404Error('Fuente de sitio web no encontrada'));

    render(<KnowledgeBaseTraining />);
    await waitFor(() => screen.getByText('https://miempresa.com'));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar fuente de sitio web https://miempresa.com' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(screen.queryByText('https://miempresa.com')).not.toBeInTheDocument());
    expect(mockToastInfo).toHaveBeenCalledWith('Esta fuente ya fue eliminada.');
    expect(mockToastError).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Agents tab — happy path CRUD
// ---------------------------------------------------------------------------

describe('KnowledgeBaseTraining — agents tab', () => {
  async function openAgentsTab() {
    render(<KnowledgeBaseTraining />);
    fireEvent.click(screen.getByRole('button', { name: 'Agentes IA' }));
    await waitFor(() => screen.getByText('Soporte Técnico'));
  }

  test('lists an inactive agent with the amber "Inactivo" badge', async () => {
    await openAgentsTab();
    expect(screen.getByText('Inactivo')).toBeInTheDocument();
  });

  test('creating an agent closes the modal and shows a success toast', async () => {
    mockListAgents.mockResolvedValueOnce({ agents: [], total: 0 });
    mockCreateAgent.mockResolvedValue({
      id: 'agent-2', name: 'Ventas', systemPrompt: 'Eres un asesor de ventas.',
      isActive: false, createdAt: '2026-07-05T10:00:00.000Z',
    });

    render(<KnowledgeBaseTraining />);
    fireEvent.click(screen.getByRole('button', { name: 'Agentes IA' }));
    await waitFor(() => screen.getByText('Sin agentes IA todavía'));

    // Both the header button and the empty-state CTA share the same label —
    // either one opens the same modal, so the first match is enough here.
    fireEvent.click(screen.getAllByRole('button', { name: 'Crear agente IA' })[0]);
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ventas' } });
    fireEvent.change(screen.getByLabelText('Instrucciones (system prompt)'), {
      target: { value: 'Eres un asesor de ventas.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(mockCreateAgent).toHaveBeenCalledWith({
        name: 'Ventas', systemPrompt: 'Eres un asesor de ventas.', isActive: false,
        actions: DEFAULT_ACTIONS_PAYLOAD,
      });
    });
    await waitFor(() => screen.getByText('Ventas'));
    expect(mockToastSuccess).toHaveBeenCalledWith('Agente creado correctamente.');
  });

  test('clicking a row opens the edit modal pre-filled, and saving calls updateAgent', async () => {
    mockUpdateAgent.mockResolvedValue({ ...SAMPLE_AGENT, name: 'Soporte Técnico Nivel 2' });
    await openAgentsTab();

    fireEvent.click(screen.getByText('Soporte Técnico'));
    expect(screen.getByLabelText('Nombre')).toHaveValue('Soporte Técnico');

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Soporte Técnico Nivel 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(mockUpdateAgent).toHaveBeenCalledWith('agent-1', {
        name: 'Soporte Técnico Nivel 2', systemPrompt: SAMPLE_AGENT.systemPrompt, isActive: false,
        actions: DEFAULT_ACTIONS_PAYLOAD,
      });
    });
    await waitFor(() => screen.getByText('Soporte Técnico Nivel 2'));
  });

  test('deleting an agent opens ConfirmModal, then removes the row on confirm', async () => {
    mockDeleteAgent.mockResolvedValue();
    await openAgentsTab();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar agente Soporte Técnico' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(mockDeleteAgent).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(mockDeleteAgent).toHaveBeenCalledWith('agent-1'));
    await waitFor(() => expect(screen.queryByText('Soporte Técnico')).not.toBeInTheDocument());
    expect(mockToastSuccess).toHaveBeenCalledWith('Agente eliminado correctamente.');
  });

  test('a 404 on delete removes the row and shows an info toast, not an error', async () => {
    mockDeleteAgent.mockRejectedValue(make404Error('Agente IA no encontrado'));
    await openAgentsTab();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar agente Soporte Técnico' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(screen.queryByText('Soporte Técnico')).not.toBeInTheDocument());
    expect(mockToastInfo).toHaveBeenCalledWith('Este agente ya fue eliminado.');
    expect(mockToastError).not.toHaveBeenCalled();
  });

  test('the Guardar button is disabled once the system prompt exceeds its 10000-char limit', async () => {
    await openAgentsTab();
    fireEvent.click(screen.getByRole('button', { name: 'Crear agente IA' }));

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ventas' } });
    fireEvent.change(screen.getByLabelText('Instrucciones (system prompt)'), {
      target: { value: 'a'.repeat(10001) },
    });

    const dialog = screen.getAllByRole('dialog')[0];
    expect(within(dialog).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(mockCreateAgent).not.toHaveBeenCalled();
  });

  test('a 400 error renders under the name field and keeps the modal open', async () => {
    mockListAgents.mockResolvedValueOnce({ agents: [], total: 0 });
    mockCreateAgent.mockRejectedValue(make400Error('El campo name es obligatorio'));

    render(<KnowledgeBaseTraining />);
    fireEvent.click(screen.getByRole('button', { name: 'Agentes IA' }));
    await waitFor(() => screen.getByText('Sin agentes IA todavía'));

    fireEvent.click(screen.getAllByRole('button', { name: 'Crear agente IA' })[0]);
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ventas' } });
    fireEvent.change(screen.getByLabelText('Instrucciones (system prompt)'), {
      target: { value: 'Eres un asesor de ventas.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => screen.getByText('El campo name es obligatorio'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Ventas');
  });
});

// ---------------------------------------------------------------------------
// Agent actions editor (COMP-01) — 5 fixed action rows inside the agent modal
// ---------------------------------------------------------------------------

describe('KnowledgeBaseTraining — agent actions editor (COMP-01)', () => {
  async function openCreateAgentModal() {
    render(<KnowledgeBaseTraining />);
    fireEvent.click(screen.getByRole('button', { name: 'Agentes IA' }));
    await waitFor(() => screen.getByText('Soporte Técnico'));
    fireEvent.click(screen.getByRole('button', { name: 'Crear agente IA' }));
  }

  test('a row\'s instructions textarea is hidden until its toggle is enabled', async () => {
    await openCreateAgentModal();

    expect(screen.queryByLabelText('Instrucciones para Cerrar conversación')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Cerrar conversación'));
    expect(screen.getByLabelText('Instrucciones para Cerrar conversación')).toBeInTheDocument();

    // AnimatePresence unmounts the textarea only after its exit transition
    // finishes, so removal must be awaited instead of asserted synchronously.
    fireEvent.click(screen.getByLabelText('Cerrar conversación'));
    await waitFor(() => {
      expect(screen.queryByLabelText('Instrucciones para Cerrar conversación')).not.toBeInTheDocument();
    });
  });

  test('enabling an action and typing instructions includes it enabled in the submit payload', async () => {
    mockCreateAgent.mockResolvedValue({
      id: 'agent-3', name: 'Cobros', systemPrompt: 'Eres un agente de cobros.',
      isActive: false, createdAt: '2026-07-06T10:00:00.000Z',
    });
    await openCreateAgentModal();

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Cobros' } });
    fireEvent.change(screen.getByLabelText('Instrucciones (system prompt)'), {
      target: { value: 'Eres un agente de cobros.' },
    });

    fireEvent.click(screen.getByLabelText('Actualizar etiquetas'));
    fireEvent.change(screen.getByLabelText('Instrucciones para Actualizar etiquetas'), {
      target: { value: "Etiquetar como 'Urgente' cuando el cliente mencione pérdida de dinero." },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(mockCreateAgent).toHaveBeenCalledWith({
        name: 'Cobros', systemPrompt: 'Eres un agente de cobros.', isActive: false,
        actions: [
          { actionType: 'close_conversation', isEnabled: false, instructions: null },
          { actionType: 'assign_to_agent', isEnabled: false, instructions: null },
          { actionType: 'update_lifecycle', isEnabled: false, instructions: null },
          {
            actionType: 'update_tags', isEnabled: true,
            instructions: "Etiquetar como 'Urgente' cuando el cliente mencione pérdida de dinero.",
          },
          { actionType: 'add_internal_comment', isEnabled: false, instructions: null },
        ],
      });
    });
  });

  test('an enabled row exceeding 2000 characters shows an inline error and disables Guardar', async () => {
    await openCreateAgentModal();

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Cobros' } });
    fireEvent.change(screen.getByLabelText('Instrucciones (system prompt)'), {
      target: { value: 'Eres un agente de cobros.' },
    });

    fireEvent.click(screen.getByLabelText('Cerrar conversación'));
    fireEvent.change(screen.getByLabelText('Instrucciones para Cerrar conversación'), {
      target: { value: 'a'.repeat(2001) },
    });

    expect(screen.getByText('Las instrucciones no pueden superar 2000 caracteres.')).toBeInTheDocument();
    const dialog = screen.getAllByRole('dialog')[0];
    expect(within(dialog).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(mockCreateAgent).not.toHaveBeenCalled();
  });

  test('the status banner switches from amber (draft) to emerald (active) live as the Activo checkbox toggles', async () => {
    await openCreateAgentModal();

    expect(screen.getByText(/no responde conversaciones ni ejecuta acciones hasta que lo actives/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Activo'));

    expect(screen.getByText(/ejecuta sus acciones habilitadas en conversaciones reales/i)).toBeInTheDocument();
    expect(screen.queryByText(/no responde conversaciones ni ejecuta acciones/i)).not.toBeInTheDocument();
  });
});
