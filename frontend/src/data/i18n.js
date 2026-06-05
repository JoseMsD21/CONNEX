// Translation strings for CONNEX UI.
// Add new keys in all three languages when adding new translatable text.
// Components access these via the useSettings() hook: const { t } = useSettings();

const es = {
  // Sidebar nav
  'nav.inbox':        'Bandeja de Entrada',
  'nav.contacts':     'Contactos',
  'nav.reports':      'Reportes',
  'nav.settings':     'Configuración',
  'nav.channels':     'Canales',
  'nav.addChannel':   'Añadir Canal',
  'nav.knowledge':    'Conocimiento',
  'nav.automations':  'Automatizaciones',
  'nav.analytics':    'Analytics',
  'nav.status.new':   'Nuevos',
  'nav.status.progress': 'En progreso',
  'nav.status.resolved': 'Resueltos',
  'nav.logout':       'Cerrar Sesión',
  'nav.status.label': 'Estados',

  // Settings tabs
  'tab.general':       'General',
  'tab.security':      'Seguridad',
  'tab.notifications': 'Notificaciones',
  'tab.integrations':  'Integraciones',
  'tab.ai':            'Asistente IA',

  // Settings — General
  'general.title':    'Configuración General',
  'general.company':  'Nombre de la Empresa',
  'general.email':    'Correo de Contacto',
  'general.timezone': 'Zona Horaria',
  'general.language': 'Idioma',
  'general.saved':    '¡Cambios guardados correctamente!',

  // Settings — Security
  'security.title':   'Cambiar Contraseña',
  'security.current': 'Contraseña actual',
  'security.new':     'Nueva contraseña',
  'security.confirm': 'Confirmar nueva contraseña',
  'security.save':    'Actualizar Contraseña',

  // Settings — Notifications
  'notif.title':             'Notificaciones',
  'notif.email.label':       'Alertas por email',
  'notif.email.desc':        'Recibe un email cuando llegue un mensaje nuevo',
  'notif.newConv.label':     'Nueva conversación',
  'notif.newConv.desc':      'Notificación cuando se crea una conversación nueva',
  'notif.msgReceived.label': 'Mensaje recibido',
  'notif.msgReceived.desc':  'Notificación cuando llega un mensaje en una conversación',
  'notif.assigned.label':    'Agente asignado',
  'notif.assigned.desc':     'Notificación cuando se te asigna una conversación',
  'notif.save':              'Guardar Preferencias',
  'notif.saved':             '¡Preferencias guardadas!',
  'notif.loading':           'Cargando preferencias...',

  // Common actions
  'action.save':    'Guardar Cambios',
  'action.saving':  'Guardando...',
  'action.cancel':  'Cancelar',

  // Inbox
  'inbox.empty':       'Bandeja de entrada vacía',
  'inbox.emptyDesc':   'Aquí aparecerán tus conversaciones',
  'inbox.select':      'Selecciona una conversación',
  'inbox.noMessages':  'No hay mensajes',
  'inbox.replyVia':    'Responder por',
  'inbox.loading':     'Cargando conversaciones...',

  // Languages (for selector)
  'lang.es': 'Español',
  'lang.en': 'English',
  'lang.pt': 'Português',
};

const en = {
  'nav.inbox':       'Inbox',
  'nav.contacts':    'Contacts',
  'nav.reports':     'Reports',
  'nav.settings':    'Settings',
  'nav.channels':    'Channels',
  'nav.addChannel':  'Add Channel',
  'nav.status.new':  'New',
  'nav.status.progress': 'In progress',
  'nav.status.resolved': 'Resolved',
  'nav.logout':       'Log Out',
  'nav.status.label': 'Status',
  'nav.knowledge':    'Knowledge Base',
  'nav.automations':  'Automations',
  'nav.analytics':    'Analytics',

  'tab.general':       'General',
  'tab.security':      'Security',
  'tab.notifications': 'Notifications',
  'tab.integrations':  'Integrations',
  'tab.ai':            'AI Assistant',

  'general.title':    'General Settings',
  'general.company':  'Company Name',
  'general.email':    'Contact Email',
  'general.timezone': 'Time Zone',
  'general.language': 'Language',
  'general.saved':    'Changes saved successfully!',

  'security.title':   'Change Password',
  'security.current': 'Current password',
  'security.new':     'New password',
  'security.confirm': 'Confirm new password',
  'security.save':    'Update Password',

  'notif.title':             'Notifications',
  'notif.email.label':       'Email alerts',
  'notif.email.desc':        'Receive an email when a new message arrives',
  'notif.newConv.label':     'New conversation',
  'notif.newConv.desc':      'Notification when a new conversation is created',
  'notif.msgReceived.label': 'Message received',
  'notif.msgReceived.desc':  'Notification when a message arrives in a conversation',
  'notif.assigned.label':    'Agent assigned',
  'notif.assigned.desc':     'Notification when a conversation is assigned to you',
  'notif.save':              'Save Preferences',
  'notif.saved':             'Preferences saved!',
  'notif.loading':           'Loading preferences...',

  'action.save':    'Save Changes',
  'action.saving':  'Saving...',
  'action.cancel':  'Cancel',

  'inbox.empty':       'Empty inbox',
  'inbox.emptyDesc':   'Your conversations will appear here',
  'inbox.select':      'Select a conversation',
  'inbox.noMessages':  'No messages',
  'inbox.replyVia':    'Reply via',
  'inbox.loading':     'Loading conversations...',

  'lang.es': 'Español',
  'lang.en': 'English',
  'lang.pt': 'Português',
};

const pt = {
  'nav.inbox':       'Caixa de Entrada',
  'nav.contacts':    'Contatos',
  'nav.reports':     'Relatórios',
  'nav.settings':    'Configurações',
  'nav.channels':    'Canais',
  'nav.addChannel':  'Adicionar Canal',
  'nav.status.new':  'Novos',
  'nav.status.progress': 'Em andamento',
  'nav.status.resolved': 'Resolvidos',
  'nav.logout':       'Sair',
  'nav.status.label': 'Status',
  'nav.knowledge':    'Base de Conhecimento',
  'nav.automations':  'Automações',
  'nav.analytics':    'Analytics',

  'tab.general':       'Geral',
  'tab.security':      'Segurança',
  'tab.notifications': 'Notificações',
  'tab.integrations':  'Integrações',
  'tab.ai':            'Assistente IA',

  'general.title':    'Configuração Geral',
  'general.company':  'Nome da Empresa',
  'general.email':    'E-mail de Contato',
  'general.timezone': 'Fuso Horário',
  'general.language': 'Idioma',
  'general.saved':    'Alterações salvas com sucesso!',

  'security.title':   'Alterar Senha',
  'security.current': 'Senha atual',
  'security.new':     'Nova senha',
  'security.confirm': 'Confirmar nova senha',
  'security.save':    'Atualizar Senha',

  'notif.title':             'Notificações',
  'notif.email.label':       'Alertas por e-mail',
  'notif.email.desc':        'Receba um e-mail quando uma nova mensagem chegar',
  'notif.newConv.label':     'Nova conversa',
  'notif.newConv.desc':      'Notificação quando uma nova conversa é criada',
  'notif.msgReceived.label': 'Mensagem recebida',
  'notif.msgReceived.desc':  'Notificação quando uma mensagem chega em uma conversa',
  'notif.assigned.label':    'Agente atribuído',
  'notif.assigned.desc':     'Notificação quando uma conversa é atribuída a você',
  'notif.save':              'Salvar Preferências',
  'notif.saved':             'Preferências salvas!',
  'notif.loading':           'Carregando preferências...',

  'action.save':    'Salvar Alterações',
  'action.saving':  'Salvando...',
  'action.cancel':  'Cancelar',

  'inbox.empty':       'Caixa de entrada vazia',
  'inbox.emptyDesc':   'Suas conversas aparecerão aqui',
  'inbox.select':      'Selecione uma conversa',
  'inbox.noMessages':  'Sem mensagens',
  'inbox.replyVia':    'Responder por',
  'inbox.loading':     'Carregando conversas...',

  'lang.es': 'Español',
  'lang.en': 'English',
  'lang.pt': 'Português',
};

export const translations = { es, en, pt };
