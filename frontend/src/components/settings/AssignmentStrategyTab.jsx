/**
 * AssignmentStrategyTab.jsx — "Asignación" settings page (COMP-05).
 *
 * Lets owner/admin pick how incoming conversations are routed to agents:
 * load_based (default), round_robin, shift_based, customer_type or
 * language_based. Rendered from Settings.jsx behind the 'assignment' nav
 * item, which is adminOnly — this component assumes the caller already
 * gated visibility for owner/admin (the backend route also requires
 * auth + resolveTenant, same pattern as BusinessHoursTab).
 *
 * Extracted to its own file (mirroring KnowledgeBaseTraining.jsx) because
 * Settings.jsx is already a very large file.
 */
import React, { useState, useEffect } from 'react';
import { GitBranch, Save, Loader, Users, Globe } from 'lucide-react';
import authService from '../../services/authService';
import tenantMembersService from '../../services/tenantMembersService';
import assignmentConfigService, { DEFAULT_STRATEGY } from '../../services/assignmentConfigService';
import { useIsMountedRef } from '../../hooks/useIsMountedRef';
import { FeedbackAlert } from '../channels/panelHelpers';
import Spinner from '../ui/Spinner';

// The 5 routing strategies supported by assignmentService.js selectAgentByStrategy.
const ASSIGNMENT_STRATEGIES = [
  {
    value: 'load_based',
    label: 'Por carga de trabajo',
    description: 'Asigna al agente disponible con menos conversaciones activas. Es el comportamiento por defecto.',
  },
  {
    value: 'round_robin',
    label: 'Round robin',
    description: 'Rota las conversaciones entre agentes disponibles en orden, sin importar su carga actual.',
  },
  {
    value: 'shift_based',
    label: 'Por turno',
    description: 'Solo asigna conversaciones dentro del horario comercial configurado; fuera de horario van a la cola de espera.',
  },
  {
    value: 'customer_type',
    label: 'Por tipo de cliente',
    description: 'Deriva clientes nuevos y clientes recurrentes a equipos de agentes distintos.',
  },
  {
    value: 'language_based',
    label: 'Por idioma',
    description: 'Asigna la conversación a un agente que hable el idioma detectado del contacto.',
  },
];

/** Returns a new array with memberId added or removed — never mutates the input. */
function toggleMemberInList(list, memberId) {
  return list.includes(memberId)
    ? list.filter((id) => id !== memberId)
    : [...list, memberId];
}

/**
 * Loads the assignment strategy config and the tenant member list in parallel.
 * Extracted from the hook body to keep useAssignmentStrategy short and readable.
 */
async function loadAssignmentStrategyData(tenantId, isMountedRef, setters) {
  try {
    const [config, memberList] = await Promise.all([
      assignmentConfigService.getAssignmentStrategyConfig(tenantId),
      tenantMembersService.listMembers(tenantId),
    ]);
    if (!isMountedRef.current) return;
    setters.setAssignmentStrategy(config.assignmentStrategy);
    setters.setNewCustomerTeamMemberIds(config.newCustomerTeamMemberIds);
    setters.setReturningCustomerTeamMemberIds(config.returningCustomerTeamMemberIds);
    setters.setMembers(Array.isArray(memberList) ? memberList : (memberList.members ?? []));
  } catch (_err) {
    if (isMountedRef.current) {
      setters.setFeedback({ type: 'error', text: 'No se pudo cargar la configuración de asignación.' });
    }
  } finally {
    if (isMountedRef.current) setters.setLoading(false);
  }
}

function useAssignmentStrategy(tenantId) {
  const [assignmentStrategy, setAssignmentStrategy] = useState(DEFAULT_STRATEGY);
  const [newCustomerTeamMemberIds, setNewCustomerTeamMemberIds] = useState([]);
  const [returningCustomerTeamMemberIds, setReturningCustomerTeamMemberIds] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const isMountedRef = useIsMountedRef();

  useEffect(() => {
    if (!tenantId) { setLoading(false); return; }
    loadAssignmentStrategyData(tenantId, isMountedRef, {
      setAssignmentStrategy, setNewCustomerTeamMemberIds,
      setReturningCustomerTeamMemberIds, setMembers, setFeedback, setLoading,
    });
  }, [tenantId, isMountedRef]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await assignmentConfigService.saveAssignmentStrategyConfig(tenantId, {
        assignmentStrategy, newCustomerTeamMemberIds, returningCustomerTeamMemberIds,
      });
      setFeedback({ type: 'success', text: 'Estrategia de asignación guardada correctamente.' });
    } catch (_err) {
      setFeedback({ type: 'error', text: 'No se pudo guardar la estrategia de asignación.' });
    } finally {
      setSaving(false);
    }
  };

  return {
    assignmentStrategy, setAssignmentStrategy,
    newCustomerTeamMemberIds, setNewCustomerTeamMemberIds,
    returningCustomerTeamMemberIds, setReturningCustomerTeamMemberIds,
    members, loading, saving, feedback, handleSave,
  };
}

/** A single selectable strategy card, with its one-line explanation below the label. */
function StrategyOption({ strategy, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full text-left p-4 rounded-lg border transition ${
        selected
          ? 'bg-indigo-600/10 border-indigo-500'
          : 'bg-slate-700 border-slate-600 hover:border-slate-500'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <span className={`w-4 h-4 rounded-full border-2 shrink-0 ${
          selected ? 'border-indigo-400 bg-indigo-500' : 'border-slate-500'
        }`} />
        <p className={`font-semibold text-sm ${selected ? 'text-white' : 'text-slate-200'}`}>
          {strategy.label}
        </p>
      </div>
      <p className="text-slate-400 text-xs mt-1 ml-[26px]">{strategy.description}</p>
    </button>
  );
}

function StrategySelector({ assignmentStrategy, onChange }) {
  return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-4">
      <h2 className="text-xl font-bold text-white flex items-center gap-2">
        <GitBranch size={20} className="text-indigo-400" />
        Estrategia de Asignación
      </h2>
      <p className="text-slate-400 text-sm">
        Define cómo se reparten automáticamente las conversaciones entrantes entre los agentes disponibles.
        Solo aplica cuando el modo de asignación es automático.
      </p>
      <div className="space-y-2">
        {ASSIGNMENT_STRATEGIES.map((strategy) => (
          <StrategyOption
            key={strategy.value}
            strategy={strategy}
            selected={assignmentStrategy === strategy.value}
            onSelect={() => onChange(strategy.value)}
          />
        ))}
      </div>
    </div>
  );
}

/** Checkbox list of tenant members for a single team (new or returning customers). */
function MemberChecklist({ title, members, selectedIds, onToggle }) {
  return (
    <div>
      <p className="text-sm font-semibold text-slate-300 mb-2">{title}</p>
      {members.length === 0 ? (
        <p className="text-slate-500 text-xs">No hay miembros disponibles.</p>
      ) : (
        <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {members.map((member) => (
            <li key={member.id}>
              <label className="flex items-center gap-2.5 p-2 bg-slate-700 rounded-lg cursor-pointer hover:bg-slate-700/70">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(member.id)}
                  onChange={() => onToggle(member.id)}
                  className="w-4 h-4 rounded accent-indigo-500 cursor-pointer shrink-0"
                />
                <span className="text-slate-200 text-sm truncate">{member.username || member.email}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CustomerTypeMemberLists({
  members, newCustomerTeamMemberIds, returningCustomerTeamMemberIds,
  onToggleNewCustomerMember, onToggleReturningCustomerMember,
}) {
  return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-5">
      <h3 className="font-bold text-white flex items-center gap-2">
        <Users size={18} className="text-indigo-400" />
        Equipos por tipo de cliente
      </h3>
      <p className="text-slate-400 text-sm">
        Selecciona qué agentes reciben conversaciones de clientes nuevos y cuáles reciben las de clientes recurrentes.
        Si un cliente no coincide con ningún agente configurado, la conversación cae de forma segura a la estrategia por carga de trabajo.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <MemberChecklist
          title="Clientes nuevos"
          members={members}
          selectedIds={newCustomerTeamMemberIds}
          onToggle={onToggleNewCustomerMember}
        />
        <MemberChecklist
          title="Clientes recurrentes"
          members={members}
          selectedIds={returningCustomerTeamMemberIds}
          onToggle={onToggleReturningCustomerMember}
        />
      </div>
    </div>
  );
}

/**
 * Informational notice shown for 'language_based'. The strategy itself is
 * already implemented backend-side (assignmentService.js filterCandidatesByLanguage
 * reads tenant_members.languages), but the members API doesn't expose/accept
 * that column yet — see the summary note for this task. Until it does, there's
 * no per-agent language selector here; the strategy still works safely, it
 * just has no agents to match against and degrades to load_based.
 */
function LanguageBasedNotice() {
  return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-2">
      <h3 className="font-bold text-white flex items-center gap-2">
        <Globe size={18} className="text-indigo-400" />
        Asignación por idioma
      </h3>
      <p className="text-slate-400 text-sm">
        Esta estrategia asigna la conversación a un agente que hable el idioma detectado del contacto.
        El idioma de cada agente se configura en su perfil individual — próximamente disponible desde la
        pestaña Equipo. Mientras tanto, si no se detecta un idioma o ningún agente lo tiene configurado,
        la asignación cae de forma segura a la estrategia por carga de trabajo.
      </p>
    </div>
  );
}

function AssignmentSaveButton({ saving }) {
  return (
    <div className="flex justify-end">
      <button
        type="submit"
        disabled={saving}
        className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
      >
        {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
        {saving ? 'Guardando...' : 'Guardar estrategia'}
      </button>
    </div>
  );
}

export default function AssignmentStrategyTab() {
  const user = authService.getUser();
  const tenantId = user?.tenantId;

  const {
    assignmentStrategy, setAssignmentStrategy,
    newCustomerTeamMemberIds, setNewCustomerTeamMemberIds,
    returningCustomerTeamMemberIds, setReturningCustomerTeamMemberIds,
    members, loading, saving, feedback, handleSave,
  } = useAssignmentStrategy(tenantId);

  if (!tenantId) {
    return (
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <p className="text-slate-400 text-sm">No hay un tenant activo. Inicia sesión de nuevo.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-slate-400 py-8">
        <Spinner size="sm" variant="ring" /> Cargando configuración de asignación...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <FeedbackAlert feedback={feedback} />

      <StrategySelector assignmentStrategy={assignmentStrategy} onChange={setAssignmentStrategy} />

      {assignmentStrategy === 'customer_type' && (
        <CustomerTypeMemberLists
          members={members}
          newCustomerTeamMemberIds={newCustomerTeamMemberIds}
          returningCustomerTeamMemberIds={returningCustomerTeamMemberIds}
          onToggleNewCustomerMember={(id) =>
            setNewCustomerTeamMemberIds(toggleMemberInList(newCustomerTeamMemberIds, id))}
          onToggleReturningCustomerMember={(id) =>
            setReturningCustomerTeamMemberIds(toggleMemberInList(returningCustomerTeamMemberIds, id))}
        />
      )}

      {assignmentStrategy === 'language_based' && <LanguageBasedNotice />}

      <AssignmentSaveButton saving={saving} />
    </form>
  );
}
