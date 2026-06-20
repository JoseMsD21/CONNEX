// Static definition of all channels available in CONNEX.
// To add a channel: add an entry here, add its icon to ChannelCard ICON_MAP, and create its wizard if needed.
export const CHANNEL_CATALOG = [
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    description: 'Conecta tu número de WhatsApp Business API para recibir y responder mensajes de clientes en tiempo real.',
    category: 'messaging',
    categoryLabel: 'Mensajería Empresarial',
    iconName: 'SiWhatsapp',
    iconColor: '#25D366',
    badge: 'Popular',
    badgeColor: 'indigo',
    isAvailable: true,
    wizardType: 'form',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    description: 'Conecta un bot de Telegram para gestionar conversaciones directamente desde el inbox de CONNEX.',
    category: 'messaging',
    categoryLabel: 'Mensajería Empresarial',
    iconName: 'SiTelegram',
    iconColor: '#26A5E4',
    badge: null,
    badgeColor: null,
    isAvailable: true,
    wizardType: 'wizard',
  },
  {
    id: 'instagram',
    name: 'Instagram Direct',
    description: 'Conecta tu cuenta de Instagram Business para gestionar mensajes directos desde CONNEX.',
    category: 'messaging',
    categoryLabel: 'Mensajería Empresarial',
    iconName: 'SiInstagram',
    iconColor: '#E1306C',
    badge: null,
    badgeColor: null,
    isAvailable: true,
    wizardType: 'form',
  },
];

export const CHANNEL_CATEGORIES = [
  { id: 'all',       label: 'Todos' },
  { id: 'messaging', label: 'Mensajería Empresarial' },
];
