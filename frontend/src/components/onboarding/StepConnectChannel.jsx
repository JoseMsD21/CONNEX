import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { SiWhatsapp, SiTelegram, SiInstagram } from 'react-icons/si';
import whatsappService from '../../services/whatsappService';
import telegramService from '../../services/telegramService';

// ── Channel catalogue ─────────────────────────────────────────────────────────

const CHANNEL_CATALOGUE = [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    Icon: SiWhatsapp,
    iconColor: 'text-emerald-400',
    activeBorder: 'border-emerald-500',
    activeBg: 'bg-emerald-900/20',
    fields: [
      { key: 'phoneNumberId', label: 'Phone Number ID',   placeholder: '12345678901234' },
      { key: 'accessToken',   label: 'Access Token',      placeholder: 'EAAxxxxxxx...' },
    ],
  },
  {
    id: 'telegram',
    label: 'Telegram',
    Icon: SiTelegram,
    iconColor: 'text-sky-400',
    activeBorder: 'border-sky-500',
    activeBg: 'bg-sky-900/20',
    fields: [
      { key: 'botToken', label: 'Bot Token', placeholder: '123456789:AAH...' },
    ],
  },
  {
    id: 'instagram',
    label: 'Instagram',
    Icon: SiInstagram,
    iconColor: 'text-pink-400',
    activeBorder: 'border-pink-500',
    activeBg: 'bg-pink-900/20',
    fields: [
      { key: 'accessToken',  label: 'Access Token',  placeholder: 'EAAxxxxxxx...' },
      { key: 'pageId',       label: 'Page ID',        placeholder: '123456789012' },
    ],
  },
];

// ── ChannelCard ───────────────────────────────────────────────────────────────

function ChannelCard({ channel, isSelected, onSelect }) {
  const { Icon } = channel;
  return (
    <button
      type="button"
      onClick={() => onSelect(channel.id)}
      className={`
        relative flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition w-full
        ${isSelected
          ? `${channel.activeBorder} ${channel.activeBg}`
          : 'border-slate-700 bg-slate-900/40 hover:border-slate-600'}
      `}
    >
      {isSelected && (
        <span className="absolute top-2 right-2 w-4 h-4 bg-indigo-600 rounded-full flex items-center justify-center">
          <Check size={10} className="text-white" />
        </span>
      )}
      <Icon size={24} className={isSelected ? channel.iconColor : 'text-slate-500'} />
      <span className={`text-sm font-semibold ${isSelected ? 'text-white' : 'text-slate-400'}`}>
        {channel.label}
      </span>
    </button>
  );
}

// ── Main step component ───────────────────────────────────────────────────────

export default function StepConnectChannel({ alreadyConnected, onConnected }) {
  const [selectedId, setSelectedId]   = useState('');
  const [credentials, setCredentials] = useState({});
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');

  const activeChannel = CHANNEL_CATALOGUE.find((c) => c.id === selectedId);

  const handleSelectChannel = (channelId) => {
    setSelectedId(channelId);
    setCredentials({});
    setError('');
  };

  const handleCredentialChange = (key, value) => {
    setCredentials((prev) => ({ ...prev, [key]: value }));
  };

  const isFormFilled = () => {
    if (!activeChannel) return false;
    return activeChannel.fields.every((f) => credentials[f.key]?.trim());
  };

  const handleConnect = async () => {
    if (!isFormFilled()) return;
    setLoading(true);
    setError('');
    try {
      if (selectedId === 'whatsapp') {
        await whatsappService.saveConfig({
          phoneNumberId: credentials.phoneNumberId,
          accessToken:   credentials.accessToken,
        });
      } else if (selectedId === 'telegram') {
        await telegramService.saveConfig({ botToken: credentials.botToken });
      }
      // Instagram config save would go here when instagramService.saveConfig is wired
      onConnected();
    } catch (err) {
      setError(err?.response?.data?.error || 'Error al conectar el canal. Verifica las credenciales.');
    } finally {
      setLoading(false);
    }
  };

  if (alreadyConnected) {
    return (
      <div className="space-y-5">
        <StepHeader />
        <div className="flex items-center gap-3 bg-emerald-900/20 border border-emerald-700/40 rounded-xl p-4">
          <Check size={18} className="text-emerald-400 shrink-0" />
          <p className="text-sm text-emerald-300 font-medium">Ya tienes un canal conectado.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <StepHeader />

      <div className="grid grid-cols-3 gap-3">
        {CHANNEL_CATALOGUE.map((ch) => (
          <ChannelCard
            key={ch.id}
            channel={ch}
            isSelected={selectedId === ch.id}
            onSelect={handleSelectChannel}
          />
        ))}
      </div>

      {activeChannel && (
        <div className="space-y-3">
          {activeChannel.fields.map((field) => (
            <div key={field.key}>
              <label className="block text-sm font-medium text-slate-300 mb-1">
                {field.label}
              </label>
              <input
                type="text"
                value={credentials[field.key] || ''}
                onChange={(e) => handleCredentialChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition text-sm font-mono"
              />
            </div>
          ))}

          {error && <p className="text-red-400 text-xs">{error}</p>}

          <button
            type="button"
            onClick={handleConnect}
            disabled={!isFormFilled() || loading}
            className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg transition text-sm font-medium"
          >
            {loading && <Loader2 size={14} className="animate-spin" />}
            {loading ? 'Conectando…' : 'Conectar canal'}
          </button>
        </div>
      )}

      {!selectedId && (
        <p className="text-xs text-slate-500 text-center">
          Selecciona un canal para comenzar la configuración.
        </p>
      )}
    </div>
  );
}

function StepHeader() {
  return (
    <div>
      <h2 className="text-xl font-bold text-white">Conecta tu primer canal</h2>
      <p className="text-slate-400 text-sm mt-1">
        Elige el canal por el que empezarás a recibir mensajes de tus clientes.
      </p>
    </div>
  );
}
