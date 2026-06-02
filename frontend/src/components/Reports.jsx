import React, { useState } from 'react';
import { BarChart3, TrendingUp, MessageCircle, Clock, AlertCircle, Loader, Download } from 'lucide-react';
import useReportsStats from '../hooks/useReportsStats';
import { useToast } from '../hooks/useToast';
import apiClient from '../services/api';

const KPI_CONFIGS = [
  { key: 'conversations', label: 'Conversaciones Totales', icon: MessageCircle, color: 'text-blue-400' },
  { key: 'open',          label: 'Conversaciones Abiertas', icon: Clock,          color: 'text-green-400' },
  { key: 'resolved',      label: 'Resueltas',               icon: TrendingUp,     color: 'text-purple-400' },
  { key: 'waiting',       label: 'En Espera',               icon: BarChart3,      color: 'text-orange-400' },
];

const CHANNEL_COLORS = {
  WhatsApp: 'from-green-500 to-green-400',
  Telegram: 'from-blue-500 to-blue-400',
  Facebook: 'from-indigo-500 to-indigo-400',
  Email:    'from-yellow-500 to-yellow-400',
  web:      'from-gray-500 to-gray-400',
};

const DEFAULT_GRADIENT = 'from-blue-500 to-blue-400';

function SkeletonBar() {
  return <div className="h-8 bg-gray-700 rounded animate-pulse" />;
}

function LoadingKPIs() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {KPI_CONFIGS.map((kpi) => (
        <div key={kpi.key} className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <SkeletonBar />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ message }) {
  return (
    <div className="flex items-center gap-3 p-4 bg-red-900/20 border border-red-700 rounded-lg text-red-400">
      <AlertCircle size={20} />
      <span>{message}</span>
    </div>
  );
}

function KPICard({ config, value }) {
  const Icon = config.icon;
  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 hover:border-gray-600 transition">
      <div className="flex items-start justify-between mb-4">
        <div>
          <p className="text-gray-400 text-sm mb-1">{config.label}</p>
          <p className="text-3xl font-bold text-white">{value ?? '—'}</p>
        </div>
        <Icon size={24} className={config.color} />
      </div>
    </div>
  );
}

function ChannelBars({ byChannel }) {
  return (
    <div className="space-y-4">
      {byChannel.map((item) => (
        <div key={item.channel}>
          <div className="flex justify-between mb-2">
            <span className="text-gray-300">{item.channel}</span>
            <span className="text-white font-semibold">{item.count}</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
            <div
              className={`bg-gradient-to-r ${CHANNEL_COLORS[item.channel] || DEFAULT_GRADIENT} h-full rounded-full transition-all`}
              style={{ width: `${item.percentage}%` }}
            />
          </div>
          <div className="text-xs text-gray-500 mt-1">{item.percentage}%</div>
        </div>
      ))}
    </div>
  );
}

function ActivityChart({ byDay }) {
  const maxCount = Math.max(...byDay.map((d) => d.count), 1);

  return (
    <div className="flex items-end justify-between h-48 gap-2">
      {byDay.map((item) => {
        const heightPct = Math.max((item.count / maxCount) * 100, 4);
        const label = item.day.slice(5);
        return (
          <div key={item.day} className="flex-1 flex flex-col items-center gap-2">
            <span className="text-xs text-gray-500">{item.count}</span>
            <div
              className={`w-full bg-gradient-to-t ${DEFAULT_GRADIENT} rounded-t-lg hover:from-blue-400 hover:to-blue-300 transition cursor-pointer`}
              style={{ height: `${heightPct}%` }}
              title={`${item.day}: ${item.count} conversaciones`}
            />
            <span className="text-xs text-gray-400">{label}</span>
          </div>
        );
      })}
    </div>
  );
}

const DATE_RANGE_DAYS = { day: 1, week: 7, month: 30, year: 365 };

const buildExportUrl = (range) => {
  const to = new Date().toISOString();
  const days = DATE_RANGE_DAYS[range] ?? 7;
  const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  return `/chat/conversations/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
};

export default function Reports() {
  const [dateRange, setDateRange] = useState('week');
  const [exporting, setExporting] = useState(false);
  const { stats, loading, error } = useReportsStats(dateRange);
  const { toast } = useToast();

  const handleExport = async () => {
    setExporting(true);
    try {
      // Use axios with responseType blob to force binary download
      const response = await apiClient.get(buildExportUrl(dateRange), {
        responseType: 'blob',
        transformResponse: [(data) => data],
      });
      const blob = new Blob([response], { type: 'text/csv' });
      const url  = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const dateTag = new Date().toISOString().slice(0, 10);
      link.href     = url;
      link.download = `conversations-${dateTag}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Archivo CSV descargado correctamente');
    } catch (_err) {
      toast.error('Error al exportar. Intenta de nuevo.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Reportes y Analytics</h1>
          <p className="text-gray-400 mt-1">Análisis de tu actividad</p>
        </div>
        <select
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value)}
          className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
        >
          <option value="day">Hoy</option>
          <option value="week">Esta Semana</option>
          <option value="month">Este Mes</option>
          <option value="year">Este Año</option>
        </select>
      </div>

      {error && <ErrorState message={error} />}

      {loading ? (
        <LoadingKPIs />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {KPI_CONFIGS.map((config) => (
            <KPICard key={config.key} config={config} value={stats?.totals?.[config.key]} />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
            <BarChart3 size={20} className="text-blue-400" />
            Conversaciones por Canal
          </h2>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => <SkeletonBar key={i} />)}
            </div>
          ) : (
            <ChannelBars byChannel={stats?.byChannel || []} />
          )}
        </div>

        <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
            <TrendingUp size={20} className="text-green-400" />
            Actividad por Período
          </h2>
          {loading ? (
            <div className="h-48 flex items-center justify-center">
              <Loader size={24} className="text-gray-500 animate-spin" />
            </div>
          ) : (
            <ActivityChart byDay={stats?.byDay || []} />
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleExport}
          disabled={exporting}
          className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-400 rounded-lg text-white font-semibold transition"
        >
          {exporting
            ? <Loader size={16} className="animate-spin" />
            : <Download size={16} />
          }
          {exporting ? 'Exportando...' : 'Exportar CSV'}
        </button>
      </div>
    </div>
  );
}
