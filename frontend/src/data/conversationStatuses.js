export const CONVERSATION_STATUS_CONFIG = {
  active: {
    label: 'Activa',
    dotClass: 'bg-indigo-500',
    textClass: 'text-indigo-400',
  },
  in_progress: {
    label: 'En progreso',
    dotClass: 'bg-violet-500',
    textClass: 'text-violet-400',
  },
  pending: {
    label: 'En espera',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-400',
  },
  resolved: {
    label: 'Resuelta',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-400',
  },
  closed: {
    label: 'Cerrada',
    dotClass: 'bg-slate-500',
    textClass: 'text-slate-400',
  },
};

export const getStatusConfig = (status) =>
  CONVERSATION_STATUS_CONFIG[status] ?? {
    label: status,
    dotClass: 'bg-slate-500',
    textClass: 'text-slate-400',
  };
