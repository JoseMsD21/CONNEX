import { SiWhatsapp, SiTelegram, SiInstagram } from 'react-icons/si';

// Static map of icon names to components — no eval, no dynamic require.
// To add a channel icon: import it above and add it here.
const ICON_MAP = {
  SiWhatsapp,
  SiTelegram,
  SiInstagram,
};

const BADGE_STYLES = {
  indigo: 'bg-indigo-600/20 text-indigo-400',
  yellow: 'bg-yellow-600/20 text-yellow-400',
};

function ChannelIcon({ iconName, iconColor }) {
  const IconComponent = ICON_MAP[iconName];
  if (!IconComponent) return null;

  // Background uses 15% opacity (hex 26) of the icon brand color
  const wrapperStyle = { backgroundColor: iconColor + '26' };

  return (
    <div
      className="w-14 h-14 rounded-2xl flex items-center justify-center"
      style={wrapperStyle}
    >
      <IconComponent size={28} color={iconColor} />
    </div>
  );
}

function ChannelBadge({ badge, badgeColor }) {
  if (!badge) return null;

  const colorClass = BADGE_STYLES[badgeColor] ?? BADGE_STYLES.indigo;

  return (
    <span
      className={`absolute top-4 right-4 text-xs font-medium px-2 py-0.5 rounded-full ${colorClass}`}
    >
      {badge}
    </span>
  );
}

function ConnectionStatus({ isConnected }) {
  if (isConnected) {
    return (
      <span className="inline-flex items-center gap-1.5 bg-emerald-500/15 text-emerald-400 text-xs px-2.5 py-1 rounded-full">
        <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
        Conectado
      </span>
    );
  }

  return (
    <span className="bg-slate-700 text-slate-400 text-xs px-2.5 py-1 rounded-full">
      Sin conectar
    </span>
  );
}

function ChannelAction({ isConnected, onConnect, onManage }) {
  if (isConnected) {
    return (
      <button
        onClick={onManage}
        className="w-full px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium rounded-lg transition-colors text-center"
      >
        Gestionar
      </button>
    );
  }

  return (
    <button
      onClick={onConnect}
      className="w-full px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors text-center"
    >
      Conectar
    </button>
  );
}

export default function ChannelCard({ channel, isConnected, onConnect, onManage }) {
  return (
    <div className="relative bg-slate-800 border border-slate-700 rounded-2xl p-6 hover:border-slate-500 transition-colors duration-150 flex flex-col gap-4">
      <ChannelBadge badge={channel.badge} badgeColor={channel.badgeColor} />

      <ChannelIcon iconName={channel.iconName} iconColor={channel.iconColor} />

      <div className="flex flex-col gap-1">
        <span className="text-white font-semibold text-base">{channel.name}</span>
        <p className="text-slate-400 text-sm leading-relaxed line-clamp-2">
          {channel.description}
        </p>
      </div>

      <ConnectionStatus isConnected={isConnected} />

      <div className="mt-auto">
        <ChannelAction
          isConnected={isConnected}
          onConnect={onConnect}
          onManage={onManage}
        />
      </div>
    </div>
  );
}
