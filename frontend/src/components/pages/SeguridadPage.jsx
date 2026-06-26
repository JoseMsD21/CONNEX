import React from 'react';
import { Lock, Shield, Key, Server, Eye, FileCheck, RefreshCw, AlertTriangle } from 'lucide-react';
import PageLayout from './PageLayout';

const PILLARS = [
  {
    icon: Key,
    title: 'Autenticación segura con JWT',
    desc: 'Todos los accesos están protegidos con JSON Web Tokens firmados con secretos de al menos 64 caracteres. Los tokens tienen expiración de 7 días y se renuevan automáticamente en cada sesión activa. Las contraseñas se almacenan únicamente como hash bcrypt con factor de costo 10 (imposible de revertir).',
    badge: 'Implementado',
    badgeColor: 'green',
  },
  {
    icon: Lock,
    title: 'Cifrado en tránsito (HTTPS/TLS)',
    desc: 'Toda comunicación entre el cliente (navegador o app) y los servidores de CONNEX viaja cifrada con TLS 1.2 o superior. Los certificados SSL son emitidos por Let\'s Encrypt y se renuevan automáticamente. No existen comunicaciones en texto plano en entorno de producción.',
    badge: 'Implementado',
    badgeColor: 'green',
  },
  {
    icon: Shield,
    title: 'Protección contra inyección SQL',
    desc: 'Todas las consultas a SQL Server utilizan parámetros nombrados con el driver mssql (prepared statements). Ninguna query se construye por concatenación de strings. Esta práctica elimina la vulnerabilidad OWASP A03 (Injection).',
    badge: 'Implementado',
    badgeColor: 'green',
  },
  {
    icon: Server,
    title: 'CORS restringido por origen',
    desc: 'La API solo acepta peticiones del origen autorizado del frontend (configurado por variable de entorno CORS_ORIGIN). En producción nunca se usa origin: "*". Esto previene que sitios externos realicen peticiones autenticadas en nombre de usuarios.',
    badge: 'Implementado',
    badgeColor: 'green',
  },
  {
    icon: Eye,
    title: 'Logs sin datos sensibles',
    desc: 'Ningún log del sistema incluye contraseñas, tokens JWT, números de documento, datos bancarios ni información personal sensible en texto plano. Los logs de autenticación solo registran el evento y el email (nunca el resultado del hash).',
    badge: 'Implementado',
    badgeColor: 'green',
  },
  {
    icon: RefreshCw,
    title: 'Rate limiting en endpoints de autenticación',
    desc: 'Se limitan los intentos de login y registro a 5 solicitudes por IP cada 15 minutos, previniendo ataques de fuerza bruta. El endpoint de mensajería tiene un límite de 100 req/min. Implementado con @fastify/rate-limit.',
    badge: 'Próximamente',
    badgeColor: 'yellow',
  },
  {
    icon: FileCheck,
    title: 'Validación de inputs en backend',
    desc: 'Todos los inputs de usuarios se validan en el servidor independientemente de la validación del frontend. Se utiliza JSON Schema de Fastify para bloquear campos inesperados (additionalProperties: false) y validar formatos de email y longitudes de contraseña.',
    badge: 'Parcial',
    badgeColor: 'yellow',
  },
  {
    icon: AlertTriangle,
    title: 'Manejo de errores sin stack traces',
    desc: 'Los errores de producción devuelven mensajes genéricos al cliente (no se expone el stack trace ni el tipo de excepción). Los detalles completos solo quedan en los logs del servidor, accesibles únicamente para el equipo técnico.',
    badge: 'Implementado',
    badgeColor: 'green',
  },
];

const OWASP = [
  { code: 'A01', name: 'Broken Access Control', status: 'Cubierto', detail: 'Todos los endpoints privados requieren JWT válido en preHandler' },
  { code: 'A02', name: 'Cryptographic Failures', status: 'Cubierto', detail: 'bcrypt rounds=10, JWT secret ≥64 chars, HTTPS/TLS obligatorio' },
  { code: 'A03', name: 'Injection', status: 'Cubierto', detail: 'Queries parametrizadas con mssql .input()' },
  { code: 'A04', name: 'Insecure Design', status: 'Parcial', detail: 'En revisión continua en cada sprint' },
  { code: 'A05', name: 'Security Misconfiguration', status: 'Cubierto', detail: 'CORS restrictivo, sin valores por defecto inseguros en producción' },
  { code: 'A07', name: 'Auth & Session Failures', status: 'Parcial', detail: 'JWT implementado; refresh token y 2FA próximamente' },
  { code: 'A09', name: 'Logging Failures', status: 'Cubierto', detail: 'Logs estructurados sin datos sensibles' },
];

const badgeColors = {
  green: 'bg-green-900/30 text-green-400 border-green-700',
  yellow: 'bg-yellow-900/30 text-yellow-400 border-yellow-700',
  red: 'bg-red-900/30 text-red-400 border-red-700',
};

const owaspColors = {
  Cubierto: 'text-green-400',
  Parcial: 'text-yellow-400',
  Pendiente: 'text-red-400',
};

export default function SeguridadPage({ onBack }) {
  return (
    <PageLayout title="Seguridad" onBack={onBack}>
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-white mb-4">Seguridad en cada capa</h1>
        <p className="text-slate-400 text-lg max-w-2xl mx-auto">
          La seguridad no es un add-on en CONNEX — es parte del diseño desde el primer día.
          Aquí explicamos qué hacemos para proteger tus datos y los de tus clientes.
        </p>
      </div>

      {/* Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-14">
        {PILLARS.map((p) => {
          const Icon = p.icon;
          return (
            <div key={p.title} className="p-5 bg-slate-800 border border-slate-700 rounded-xl">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-indigo-500/10 rounded-lg flex items-center justify-center">
                    <Icon size={18} className="text-indigo-400" />
                  </div>
                  <h3 className="text-white font-semibold text-sm">{p.title}</h3>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${badgeColors[p.badgeColor]}`}>
                  {p.badge}
                </span>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed">{p.desc}</p>
            </div>
          );
        })}
      </div>

      {/* OWASP Top 10 */}
      <div className="mb-12">
        <h2 className="text-2xl font-bold text-white mb-6">OWASP Top 10 — Estado actual</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-slate-400 text-left">
                <th className="pb-3 pr-4">Código</th>
                <th className="pb-3 pr-4">Vulnerabilidad</th>
                <th className="pb-3 pr-4">Estado</th>
                <th className="pb-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {OWASP.map((row) => (
                <tr key={row.code}>
                  <td className="py-3 pr-4 text-slate-500 font-mono">{row.code}</td>
                  <td className="py-3 pr-4 text-white">{row.name}</td>
                  <td className={`py-3 pr-4 font-semibold ${owaspColors[row.status]}`}>{row.status}</td>
                  <td className="py-3 text-slate-400">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data residency */}
      <div className="p-6 bg-slate-800 border border-slate-700 rounded-2xl">
        <h2 className="text-xl font-bold text-white mb-3">Datos y cumplimiento normativo</h2>
        <ul className="space-y-3 text-slate-400 text-sm">
          <li className="flex items-start gap-2">
            <span className="text-indigo-400 shrink-0">▸</span>
            <span><strong className="text-white">Ley 1581 de 2012 (Colombia)</strong> — Protección de datos personales. CONNEX actúa como encargado del tratamiento de datos de los clientes finales de su empresa.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-indigo-400 shrink-0">▸</span>
            <span><strong className="text-white">Retención de datos</strong> — Los datos se conservan durante la vigencia del contrato + 5 años según las obligaciones legales colombianas. Puedes solicitar exportación o eliminación en cualquier momento.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-indigo-400 shrink-0">▸</span>
            <span><strong className="text-white">Reporte de incidentes</strong> — En caso de una brecha de seguridad que afecte datos personales, notificamos a los clientes afectados en un máximo de 72 horas (alineado con buenas prácticas GDPR y Decreto 1377/2013).</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-indigo-400 shrink-0">▸</span>
            <span><strong className="text-white">Contacto de seguridad</strong> — Para reportar vulnerabilidades o incidentes: <span className="text-indigo-400">seguridad@connex.io</span></span>
          </li>
        </ul>
      </div>
    </PageLayout>
  );
}
