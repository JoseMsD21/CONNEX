import React from 'react';
import { Target, Heart, Zap, Users, MapPin, Globe } from 'lucide-react';
import PageLayout from './PageLayout';

const VALUES = [
  { icon: Target, title: 'Enfoque en el cliente', desc: 'Cada decisión de producto parte de un problema real de un equipo de atención al cliente colombiano o latinoamericano.' },
  { icon: Zap, title: 'Velocidad sin sacrificar calidad', desc: 'Lanzamos rápido, aprendemos de los usuarios y mejoramos de forma continua. Sin esperar la versión perfecta.' },
  { icon: Heart, title: 'Democratizar la tecnología', desc: 'Herramientas de atención omnichannel de nivel enterprise no deberían ser solo para las grandes corporaciones.' },
  { icon: Globe, title: 'Construido para Latinoamérica', desc: 'Precios en COP, soporte en español, cumplimiento con legislación colombiana y foco en los canales más usados en la región.' },
];

const TEAM = [
  { name: 'Equipo de Producto', role: 'Diseño y experiencia de usuario', initials: 'PD' },
  { name: 'Equipo Backend', role: 'Infraestructura y API', initials: 'BE' },
  { name: 'Equipo Frontend', role: 'Interfaces y experiencia web', initials: 'FE' },
  { name: 'Equipo Comercial', role: 'Ventas y alianzas estratégicas', initials: 'CO' },
];

const MILESTONES = [
  { year: '2024 T3', event: 'Idea y validación del problema — 30+ entrevistas a empresas colombianas' },
  { year: '2024 T4', event: 'MVP interno: bandeja unificada + WhatsApp + chat web' },
  { year: '2025 T1', event: 'Beta privada con primeros 5 clientes piloto' },
  { year: '2025 T2', event: 'Lanzamiento público — Fase de estabilización' },
  { year: '2025 T4', event: 'Integración IA y módulo de automatización (planificado)' },
  { year: '2026', event: 'Expansión regional y módulo Enterprise multi-tenant (planificado)' },
];

export default function AcercaDePage({ onBack }) {
  return (
    <PageLayout title="Acerca de" onBack={onBack}>
      {/* Hero */}
      <div className="text-center mb-14">
        <h1 className="text-4xl font-bold text-white mb-6">
          Construimos la plataforma que{' '}
          <span className="bg-gradient-to-r from-indigo-400 to-indigo-600 bg-clip-text text-transparent">
            nosotros mismos queríamos usar
          </span>
        </h1>
        <p className="text-slate-400 text-lg max-w-2xl mx-auto leading-relaxed">
          CONNEX nació de una frustración real: los equipos de atención al cliente en Colombia
          estaban usando 4 o 5 aplicaciones distintas para responder WhatsApp, email, Instagram y chat web.
          Decidimos construir una sola plataforma que lo hiciera todo.
        </p>
      </div>

      {/* Mission */}
      <div className="mb-14 p-7 bg-indigo-600/10 border border-indigo-500/30 rounded-2xl">
        <h2 className="text-xl font-bold text-white mb-3">Nuestra misión</h2>
        <p className="text-slate-300 text-lg leading-relaxed">
          Democratizar la atención al cliente omnichannel para empresas colombianas y latinoamericanas,
          ofreciendo herramientas de nivel enterprise a precios accesibles para pymes y startups.
        </p>
      </div>

      {/* Values */}
      <div className="mb-14">
        <h2 className="text-2xl font-bold text-white mb-6">Lo que nos mueve</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {VALUES.map((v) => {
            const Icon = v.icon;
            return (
              <div key={v.title} className="p-5 bg-slate-800 border border-slate-700 rounded-xl">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 bg-indigo-500/10 rounded-lg flex items-center justify-center">
                    <Icon size={18} className="text-indigo-400" />
                  </div>
                  <h3 className="text-white font-semibold">{v.title}</h3>
                </div>
                <p className="text-slate-400 text-sm leading-relaxed">{v.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Timeline */}
      <div className="mb-14">
        <h2 className="text-2xl font-bold text-white mb-6">Historia del proyecto</h2>
        <div className="space-y-4">
          {MILESTONES.map((m, i) => (
            <div key={i} className="flex gap-4">
              <div className="shrink-0 pt-1">
                <div className="w-2 h-2 bg-indigo-500 rounded-full mt-1.5" />
              </div>
              <div className="flex-1 pb-4 border-b border-slate-800">
                <span className="text-indigo-400 text-xs font-mono font-bold">{m.year}</span>
                <p className="text-slate-300 text-sm mt-1">{m.event}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Team */}
      <div className="mb-14">
        <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
          <Users size={22} className="text-indigo-400" />
          El equipo
        </h2>
        <p className="text-slate-400 text-sm mb-6">
          Somos un equipo pequeño pero apasionado, construyendo CONNEX desde Colombia con visión latinoamericana.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {TEAM.map((member) => (
            <div key={member.name} className="p-4 bg-slate-800 border border-slate-700 rounded-xl text-center">
              <div className="w-12 h-12 bg-indigo-600/20 border border-indigo-500/30 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-indigo-400 font-bold text-sm">{member.initials}</span>
              </div>
              <p className="text-white text-sm font-semibold">{member.name}</p>
              <p className="text-slate-500 text-xs mt-1">{member.role}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Location */}
      <div className="p-6 bg-slate-800 border border-slate-700 rounded-2xl flex items-start gap-4">
        <div className="w-10 h-10 bg-indigo-500/10 rounded-lg flex items-center justify-center shrink-0">
          <MapPin size={20} className="text-indigo-400" />
        </div>
        <div>
          <h3 className="text-white font-semibold mb-1">Bogotá, Colombia</h3>
          <p className="text-slate-400 text-sm">
            Nacimos en Colombia y pensamos desde Colombia. Entendemos los tiempos de respuesta de los bancos locales,
            las integraciones con plataformas colombianas y la normativa del país.
          </p>
        </div>
      </div>
    </PageLayout>
  );
}
