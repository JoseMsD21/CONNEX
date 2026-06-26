import React, { useState } from 'react';
import { Mail, Phone, MapPin, MessageCircle, Clock, AlertTriangle } from 'lucide-react';
import PageLayout from './PageLayout';
import { COMPANY_INFO } from '../../data/companyInfo';

// TODO: Fill real data before production — all isTemp entries must be replaced
const CONTACT_INFO = [
  {
    icon: Mail,
    label: 'Email general',
    value: 'hola@connex.io',       // TODO: Replace with real general email
    isTemp: true,
    desc: 'Respondemos en menos de 24 horas hábiles',
  },
  {
    icon: Mail,
    label: 'Soporte técnico',
    value: 'soporte@connex.io',    // TODO: Replace with real support email
    isTemp: true,
    desc: 'Para problemas técnicos y accesos',
  },
  {
    icon: Mail,
    label: 'Seguridad',
    value: 'seguridad@connex.io',  // TODO: Replace with real security email
    isTemp: true,
    desc: 'Para reportar vulnerabilidades o incidentes',
  },
  {
    icon: Phone,
    label: 'Teléfono',
    value: COMPANY_INFO.phone,     // TODO: Fill real phone in companyInfo.js
    isTemp: true,
    desc: 'Lunes a viernes, 8am – 6pm (UTC-5)',
  },
  {
    icon: MessageCircle,
    label: 'WhatsApp',
    value: COMPANY_INFO.phone,     // TODO: Fill real WhatsApp number in companyInfo.js
    isTemp: true,
    desc: 'Soporte rápido por WhatsApp',
  },
  {
    icon: MapPin,
    label: 'Dirección',
    value: COMPANY_INFO.address,   // TODO: Fill real address in companyInfo.js
    isTemp: true,
    desc: 'Reuniones presenciales con previo agendamiento',
  },
];

const SUPPORT_TIERS = [
  { plan: 'Básico', channel: 'Email', sla: '48 horas hábiles' },
  { plan: 'Profesional', channel: 'Email + Chat', sla: '8 horas hábiles' },
  { plan: 'Business', channel: 'Email + Chat + Teléfono', sla: '4 horas hábiles' },
  { plan: 'Enterprise', channel: 'Todos los canales + Gerente dedicado', sla: '1 hora' },
];

export default function ContactoPage({ onBack }) {
  const [form, setForm] = useState({ name: '', email: '', company: '', message: '', type: 'soporte' });
  const [sent, setSent] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    // TODO: Connect this form to a real backend endpoint when ready
    setSent(true);
  };

  return (
    <PageLayout title="Contacto" onBack={onBack}>
      {/* Temp warning banner */}
      <div className="mb-8 p-4 bg-yellow-900/20 border border-yellow-700/40 rounded-xl flex items-start gap-3">
        <AlertTriangle size={16} className="text-yellow-400 mt-0.5 shrink-0" />
        <p className="text-yellow-300 text-sm">
          <strong>Nota interna:</strong> Los datos de contacto mostrados son temporales. Reemplazar con información real antes del lanzamiento oficial.
        </p>
      </div>

      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-white mb-4">¿Cómo podemos ayudarte?</h1>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          Nuestro equipo está listo para ayudarte con demos, integraciones, soporte técnico y preguntas comerciales.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-14">
        {/* Contact cards */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-white mb-5">Canales de contacto</h2>
          {CONTACT_INFO.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="flex items-start gap-4 p-4 bg-slate-800 border border-slate-700 rounded-xl">
                <div className="w-9 h-9 bg-indigo-500/10 rounded-lg flex items-center justify-center shrink-0">
                  <Icon size={17} className="text-indigo-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-slate-400 text-xs">{item.label}</p>
                    {item.isTemp && (
                      <span className="text-xs px-1.5 py-0.5 bg-yellow-900/30 text-yellow-500 border border-yellow-700/40 rounded">
                        temp
                      </span>
                    )}
                  </div>
                  <p className="text-white font-medium text-sm truncate">{item.value}</p>
                  <p className="text-slate-500 text-xs mt-0.5">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Contact form */}
        <div>
          <h2 className="text-xl font-bold text-white mb-5">Escríbenos directamente</h2>
          {sent ? (
            <div className="p-6 bg-green-900/20 border border-green-700 rounded-xl text-center">
              <p className="text-green-400 font-semibold mb-2">Mensaje enviado</p>
              <p className="text-slate-400 text-sm">Te responderemos según el SLA de tu plan.</p>
              <button onClick={() => setSent(false)} className="mt-4 text-indigo-400 text-sm hover:text-indigo-300">
                Enviar otro mensaje
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-slate-400 text-xs mb-1 block">Nombre</label>
                <input
                  required
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                  placeholder="Tu nombre"
                />
              </div>
              <div>
                <label className="text-slate-400 text-xs mb-1 block">Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                  placeholder="tu@empresa.com"
                />
              </div>
              <div>
                <label className="text-slate-400 text-xs mb-1 block">Empresa</label>
                <input
                  value={form.company}
                  onChange={e => setForm({ ...form, company: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
                  placeholder="Nombre de tu empresa"
                />
              </div>
              <div>
                <label className="text-slate-400 text-xs mb-1 block">Tipo de consulta</label>
                <select
                  value={form.type}
                  onChange={e => setForm({ ...form, type: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-indigo-500 transition"
                >
                  <option value="soporte">Soporte técnico</option>
                  <option value="ventas">Información comercial / Demo</option>
                  <option value="facturacion">Facturación</option>
                  <option value="seguridad">Seguridad</option>
                  <option value="otro">Otro</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 text-xs mb-1 block">Mensaje</label>
                <textarea
                  required
                  value={form.message}
                  onChange={e => setForm({ ...form, message: e.target.value })}
                  rows={4}
                  className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition resize-none"
                  placeholder="Cuéntanos en qué podemos ayudarte..."
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white font-semibold text-sm transition"
              >
                Enviar mensaje
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Support SLA by plan */}
      <div>
        <h2 className="text-xl font-bold text-white mb-5 flex items-center gap-2">
          <Clock size={18} className="text-indigo-400" />
          SLA por plan
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-slate-400 text-left">
                <th className="pb-3 pr-6">Plan</th>
                <th className="pb-3 pr-6">Canales de soporte</th>
                <th className="pb-3">Tiempo de respuesta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {SUPPORT_TIERS.map((row) => (
                <tr key={row.plan}>
                  <td className="py-3 pr-6 text-white font-medium">{row.plan}</td>
                  <td className="py-3 pr-6 text-slate-400">{row.channel}</td>
                  <td className="py-3 text-slate-400">{row.sla}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PageLayout>
  );
}
