import React, { useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import {
  MessageCircle, Clock, Users, TrendingUp, AlertCircle, Loader,
} from 'lucide-react';
import useAnalytics from '../hooks/useAnalytics';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const RANGE_OPTIONS = [
  { value: 'day',   label: 'Hoy' },
  { value: 'week',  label: 'Esta Semana' },
  { value: 'month', label: 'Este Mes' },
  { value: 'year',  label: 'Este Año' },
];

const CHANNEL_COLORS = {
  WhatsApp: '#22c55e',
  Telegram: '#3b82f6',
  web:      '#a855f7',
  Email:    '#eab308',
};

const FALLBACK_COLOR = '#6b7280';

const BAR_COLORS = ['#3b82f6', '#22c55e', '#a855f7'];

// ---------------------------------------------------------------------------
// Shared UI primitives
// ---------------------------------------------------------------------------

function SectionTitle({ icon: Icon, label, color }) {
  return (
    <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
      <Icon size={18} className={color} />
      {label}
    </h2>
  );
}

function SkeletonRect({ h = 'h-8' }) {
  return <div className={`${h} bg-slate-700 rounded animate-pulse`} />;
}

function ErrorBanner({ message }) {
  return (
    <div className="flex items-center gap-3 p-4 bg-red-900/20 border border-red-700 rounded-lg text-red-400">
      <AlertCircle size={20} />
      <span>{message}</span>
    </div>
  );
}

function Card({ children, className = '' }) {
  return (
    <div className={`bg-slate-800 rounded-lg border border-slate-700 p-6 ${className}`}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPI cards row
// ---------------------------------------------------------------------------

const buildKpis = (data) => [
  {
    label: 'Total Conversaciones',
    value: data?.volume?.byChannel?.reduce((s, c) => s + c.count, 0) ?? '—',
    icon: MessageCircle,
    color: 'text-indigo-400',
  },
  {
    label: 'Tiempo Resp. Promedio',
    value: data?.responseTime?.overallAvgMinutes != null
      ? `${data.responseTime.overallAvgMinutes} min`
      : '—',
    icon: Clock,
    color: 'text-green-400',
  },
  {
    label: 'Mensajes Enviados',
    value: data?.messageMetrics?.totalSent ?? '—',
    icon: TrendingUp,
    color: 'text-purple-400',
  },
  {
    label: 'Agentes Activos',
    value: data?.agentPerf?.agents?.length ?? '—',
    icon: Users,
    color: 'text-orange-400',
  },
];

function KpiCard({ label, value, icon: Icon, color }) {
  return (
    <Card>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-slate-400 text-sm mb-1">{label}</p>
          <p className="text-3xl font-bold text-white">{value}</p>
        </div>
        <Icon size={24} className={color} />
      </div>
    </Card>
  );
}

function KpiRow({ data, loading }) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i}><SkeletonRect h="h-16" /></Card>
        ))}
      </div>
    );
  }

  const kpis = buildKpis(data);
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {kpis.map((kpi) => <KpiCard key={kpi.label} {...kpi} />)}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Volume bar chart (conversations per day, stacked by channel)
// ---------------------------------------------------------------------------

function ChartEmptyState({ label }) {
  return (
    <div className="flex flex-col items-center justify-center h-56 gap-2 text-slate-500">
      <TrendingUp size={36} strokeWidth={1.5} />
      <p className="text-sm">{label}</p>
    </div>
  );
}

function VolumeChart({ volume, loading }) {
  const byDay = volume?.byDay || [];
  return (
    <Card>
      <SectionTitle icon={BarChart} label="Volumen de Conversaciones por Día" color="text-indigo-400" />
      {loading ? (
        <SkeletonRect h="h-56" />
      ) : !byDay.length ? (
        <ChartEmptyState label="Sin conversaciones en el período seleccionado" />
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={byDay} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis
              dataKey="day"
              tick={{ fill: '#9ca3af', fontSize: 11 }}
              tickFormatter={(v) => v.slice(5)}
            />
            <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
            <Tooltip
              contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 8 }}
              labelStyle={{ color: '#e5e7eb' }}
              itemStyle={{ color: '#d1d5db' }}
            />
            <Bar dataKey="whatsapp" name="WhatsApp" stackId="a" fill={CHANNEL_COLORS.WhatsApp} radius={[0, 0, 0, 0]} />
            <Bar dataKey="telegram" name="Telegram"  stackId="a" fill={CHANNEL_COLORS.Telegram} radius={[0, 0, 0, 0]} />
            <Bar dataKey="web"      name="Web"       stackId="a" fill={CHANNEL_COLORS.web}      radius={[4, 4, 0, 0]} />
            <Legend wrapperStyle={{ color: '#9ca3af', fontSize: 12 }} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Channel distribution pie / donut chart
// ---------------------------------------------------------------------------

const RADIAN = Math.PI / 180;
const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
  if (percent < 0.05) return null;
  const r = innerRadius + (outerRadius - innerRadius) * 0.55;
  return (
    <text
      x={cx + r * Math.cos(-midAngle * RADIAN)}
      y={cy + r * Math.sin(-midAngle * RADIAN)}
      fill="white"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={12}
      fontWeight={600}
    >
      {`${Math.round(percent * 100)}%`}
    </text>
  );
};

function ChannelPieChart({ volume, loading }) {
  const pieData = (volume?.byChannel || [])
    .filter((c) => c.count > 0)
    .map((c) => ({ name: c.channel, value: c.count }));

  return (
    <Card>
      <SectionTitle icon={PieChart} label="Distribución por Canal" color="text-purple-400" />
      {loading ? (
        <div className="flex items-center justify-center h-56">
          <Loader size={28} className="text-slate-500 animate-spin" />
        </div>
      ) : !pieData.length ? (
        <ChartEmptyState label="Sin datos de canales en el período seleccionado" />
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={pieData}
              cx="50%"
              cy="50%"
              innerRadius={55}
              outerRadius={90}
              paddingAngle={3}
              dataKey="value"
              labelLine={false}
              label={renderCustomLabel}
            >
              {pieData.map((entry) => (
                <Cell
                  key={entry.name}
                  fill={CHANNEL_COLORS[entry.name] || FALLBACK_COLOR}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 8 }}
              itemStyle={{ color: '#d1d5db' }}
            />
            <Legend wrapperStyle={{ color: '#9ca3af', fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Message metrics bar chart
// ---------------------------------------------------------------------------

function MessageMetricsChart({ messageMetrics, loading }) {
  const chartData = (messageMetrics?.byChannel || []).map((r) => ({
    channel: r.channel,
    Enviados: r.sent,
    Recibidos: r.received,
  }));

  return (
    <Card>
      <SectionTitle icon={MessageCircle} label="Mensajes Enviados vs Recibidos" color="text-green-400" />
      {loading ? (
        <SkeletonRect h="h-56" />
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="channel" tick={{ fill: '#9ca3af', fontSize: 12 }} />
            <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
            <Tooltip
              contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 8 }}
              itemStyle={{ color: '#d1d5db' }}
            />
            <Bar dataKey="Enviados"  fill={BAR_COLORS[0]} radius={[4, 4, 0, 0]} />
            <Bar dataKey="Recibidos" fill={BAR_COLORS[1]} radius={[4, 4, 0, 0]} />
            <Legend wrapperStyle={{ color: '#9ca3af', fontSize: 12 }} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Agent performance table
// ---------------------------------------------------------------------------

const RESOLUTION_THRESHOLD_GOOD = 80;
const RESOLUTION_THRESHOLD_OK   = 60;

function resolutionColor(rate) {
  if (rate >= RESOLUTION_THRESHOLD_GOOD) return 'text-green-400';
  if (rate >= RESOLUTION_THRESHOLD_OK)   return 'text-yellow-400';
  return 'text-red-400';
}

function AgentPerfTable({ agentPerf, loading }) {
  const agents = agentPerf?.agents || [];

  return (
    <Card>
      <SectionTitle icon={Users} label="Rendimiento por Agente" color="text-orange-400" />
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <SkeletonRect key={i} h="h-10" />)}
        </div>
      ) : agents.length === 0 ? (
        <p className="text-slate-400 text-sm text-center py-8">
          Sin datos de agentes en el período seleccionado.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700">
                <th className="text-left pb-3 pr-4">Agente</th>
                <th className="text-right pb-3 px-4">Asignadas</th>
                <th className="text-right pb-3 px-4">Resueltas</th>
                <th className="text-right pb-3 px-4">Pendientes</th>
                <th className="text-right pb-3 pl-4">Tasa Resolución</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((agent, idx) => (
                <tr
                  key={agent.agentId || idx}
                  className="border-b border-slate-700/50 hover:bg-slate-700/30 transition"
                >
                  <td className="py-3 pr-4 text-white font-medium">
                    {agent.agentName || agent.agentId}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-300">{agent.assigned}</td>
                  <td className="py-3 px-4 text-right text-green-400">{agent.resolved}</td>
                  <td className="py-3 px-4 text-right text-yellow-400">{agent.pending}</td>
                  <td className={`py-3 pl-4 text-right font-bold ${resolutionColor(agent.resolutionRate)}`}>
                    {agent.resolutionRate}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Response time bar chart per agent
// ---------------------------------------------------------------------------

function ResponseTimeChart({ responseTime, loading }) {
  const chartData = (responseTime?.byAgent || []).map((a) => ({
    agent: a.agentName || a.agentId,
    'Tiempo (min)': a.avgMinutes,
  }));

  return (
    <Card>
      <SectionTitle icon={Clock} label="Tiempo Promedio de Primera Respuesta (min)" color="text-indigo-400" />
      {loading ? (
        <SkeletonRect h="h-56" />
      ) : chartData.length === 0 ? (
        <p className="text-slate-400 text-sm text-center py-8">
          Sin datos de tiempos de respuesta en el período seleccionado.
        </p>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" horizontal={false} />
            <XAxis type="number" tick={{ fill: '#9ca3af', fontSize: 11 }} unit=" min" />
            <YAxis type="category" dataKey="agent" tick={{ fill: '#9ca3af', fontSize: 11 }} width={100} />
            <Tooltip
              contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 8 }}
              itemStyle={{ color: '#d1d5db' }}
            />
            <Bar dataKey="Tiempo (min)" fill={BAR_COLORS[2]} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Page root
// ---------------------------------------------------------------------------

export default function Analytics() {
  const [range, setRange] = useState('week');
  const { data, loading, error } = useAnalytics(range);

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Analytics Avanzado</h1>
          <p className="text-slate-400 mt-1">
            Métricas detalladas de rendimiento y actividad del equipo
          </p>
        </div>
        <select
          value={range}
          onChange={(e) => setRange(e.target.value)}
          className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-indigo-500"
        >
          {RANGE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {/* Error banner */}
      {error && <ErrorBanner message={error} />}

      {/* KPI row */}
      <KpiRow data={data} loading={loading} />

      {/* Charts — row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <VolumeChart volume={data.volume} loading={loading} />
        <ChannelPieChart volume={data.volume} loading={loading} />
      </div>

      {/* Charts — row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MessageMetricsChart messageMetrics={data.messageMetrics} loading={loading} />
        <ResponseTimeChart responseTime={data.responseTime} loading={loading} />
      </div>

      {/* Agent performance table — full width */}
      <AgentPerfTable agentPerf={data.agentPerf} loading={loading} />
    </div>
  );
}
