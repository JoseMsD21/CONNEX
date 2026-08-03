import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { CHANNEL_CATALOG, CHANNEL_CATEGORIES } from '../../data/channelCatalog';
import channelsService from '../../services/channelsService';
import ChannelCard from './ChannelCard';
import ChannelCatalogFilters from './ChannelCatalogFilters';
import TelegramConnectWizard from './TelegramConnectWizard';
import WhatsAppPanel from './WhatsAppPanel';
import TelegramPanel from './TelegramPanel';
import InstagramPanel from './InstagramPanel';

function ChannelCardSkeleton() {
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 animate-pulse flex flex-col gap-4">
      <div className="w-14 h-14 bg-slate-700 rounded-2xl" />
      <div className="h-4 w-3/4 bg-slate-700 rounded" />
      <div className="space-y-2">
        <div className="h-3 w-full bg-slate-700 rounded" />
        <div className="h-3 w-2/3 bg-slate-700 rounded" />
      </div>
      <div className="h-9 w-full bg-slate-700 rounded-lg mt-auto" />
    </div>
  );
}


export default function ChannelCatalogPage() {
  const [activeCategory, setActiveCategory] = useState('all');
  const [channelStatus, setChannelStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [openPanel, setOpenPanel] = useState(null);
  const [openWizard, setOpenWizard] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const loadChannelStatus = async () => {
      try {
        const status = await channelsService.getStatus();
        if (!cancelled) {
          setChannelStatus(status);
          setIsLoading(false);
        }
      } catch (_err) {
        if (!cancelled) setIsLoading(false);
      }
    };
    loadChannelStatus();
    return () => { cancelled = true; };
  }, []);

  const visibleChannels = CHANNEL_CATALOG.filter(
    (c) => c.isAvailable && (activeCategory === 'all' || c.category === activeCategory)
  );

  const handleConnect = (channelId) => {
    const channel = CHANNEL_CATALOG.find((c) => c.id === channelId);
    if (!channel) return;
    if (channel.wizardType === 'wizard') {
      setOpenWizard(channelId);
    } else {
      setOpenPanel(channelId);
    }
  };

  const handleManage = (channelId) => {
    setOpenPanel(channelId);
  };

  const handleWizardSuccess = async () => {
    setOpenWizard(null);
    try {
      const status = await channelsService.getStatus();
      setChannelStatus(status);
    } catch (_err) {
      // Status refresh failed — channel card will reload on next mount
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-white">Catálogo de canales</h2>
        <p className="text-slate-400 text-sm mt-1">
          Gestiona tus canales de mensajería y conecta nuevos para atender a tus clientes.
        </p>
      </div>

      {/* Filtros */}
      <ChannelCatalogFilters
        categories={CHANNEL_CATEGORIES}
        activeCategory={activeCategory}
        onCategoryChange={setActiveCategory}
      />

      {/* Grid de canales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <>
            <ChannelCardSkeleton />
            <ChannelCardSkeleton />
            <ChannelCardSkeleton />
          </>
        ) : (
          visibleChannels.map((channel) => (
            <ChannelCard
              key={channel.id}
              channel={channel}
              isConnected={channelStatus?.[channel.id]?.isConnected ?? false}
              onConnect={() => handleConnect(channel.id)}
              onManage={() => handleManage(channel.id)}
            />
          ))
        )}
      </div>

      {/* Wizard de Telegram */}
      <TelegramConnectWizard
        isOpen={openWizard === 'telegram'}
        onClose={() => setOpenWizard(null)}
        onSuccess={handleWizardSuccess}
      />

      {/* Panel de configuración (modal) */}
      {openPanel && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="channel-panel-title"
            className="bg-slate-800 border border-slate-700 rounded-2xl p-6 w-full max-w-lg
                          max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center mb-4">
              <h3 id="channel-panel-title" className="text-white font-semibold text-lg">
                {openPanel === 'whatsapp' ? 'WhatsApp Business' : openPanel === 'telegram' ? 'Telegram' : 'Instagram Direct'}
              </h3>
              <button onClick={() => setOpenPanel(null)}
                      aria-label="Cerrar"
                      className="text-slate-400 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            {openPanel === 'whatsapp' && <WhatsAppPanel />}
            {openPanel === 'telegram' && <TelegramPanel />}
            {openPanel === 'instagram' && <InstagramPanel />}
          </div>
        </div>
      )}
    </div>
  );
}
