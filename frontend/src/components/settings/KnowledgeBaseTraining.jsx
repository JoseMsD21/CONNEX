/**
 * KnowledgeBaseTraining.jsx — "Base de Conocimiento IA" settings page (Phase 6B,
 * extended by COMP-01's structured agent actions).
 *
 * Two tabs: "Documentos de Entrenamiento" (default) and "Agentes IA" — the
 * active agent (only one per tenant) responds to real conversations and
 * executes its enabled actions.
 *
 * Rendered from Settings.jsx behind the 'kb-training' nav item, which is
 * adminOnly — this component assumes the caller already gated visibility for
 * owner/admin (defense in depth: the backend routes also require the same
 * role via requireRole(['owner','admin'])).
 *
 * Both tabs' hooks are owned here (not inside each tab) so switching tabs
 * back and forth doesn't refetch data that is already loaded.
 */
import React, { useState } from 'react';
import { Library, FileText, Bot } from 'lucide-react';
import { useKbDocuments } from '../../hooks/useKbDocuments';
import { useKbWebsiteSources } from '../../hooks/useKbWebsiteSources';
import { useKbAgents } from '../../hooks/useKbAgents';
import KbDocumentsTab from './KbDocumentsTab';
import KbAgentsTab from './KbAgentsTab';

const TABS = [
  { id: 'documents', label: 'Documentos de Entrenamiento', icon: FileText },
  { id: 'agents',    label: 'Agentes IA',                   icon: Bot },
];

export default function KnowledgeBaseTraining() {
  const [activeTab, setActiveTab] = useState('documents');
  const documentsState      = useKbDocuments();
  const websiteSourcesState = useKbWebsiteSources();
  const agentsState         = useKbAgents();

  const badgeCount = activeTab === 'documents' ? documentsState.documents.length : agentsState.agents.length;

  return (
    <div className="flex flex-col h-full bg-slate-900">
      <div className="px-6 pt-6 pb-4 border-b border-slate-700 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-600/20 flex items-center justify-center">
            <Library size={20} className="text-indigo-400" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold text-slate-100">Base de Conocimiento IA</h1>
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-700 text-slate-300">
                {badgeCount}
              </span>
            </div>
            <p className="text-xs text-slate-500">Entrena al Asistente IA con documentos y agentes personalizados</p>
          </div>
        </div>

        <nav className="flex gap-1 mt-5" aria-label="Secciones de base de conocimiento">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 'documents' && (
          <KbDocumentsTab
            {...documentsState}
            websiteSources={websiteSourcesState.sources}
            websiteSourcesLoading={websiteSourcesState.loading}
            websiteSourcesError={websiteSourcesState.error}
            retryWebsiteSources={websiteSourcesState.retry}
            addWebsiteSource={websiteSourcesState.addSource}
            removeWebsiteSource={websiteSourcesState.removeSource}
          />
        )}
        {activeTab === 'agents' && <KbAgentsTab {...agentsState} />}
      </div>
    </div>
  );
}
