import React from 'react';
import { Shield, Scale } from 'lucide-react';
import PageLayout from './PageLayout';
import { COMPANY_INFO } from '../../data/companyInfo';

const LAST_UPDATED = '1 de mayo de 2025';
// TODO: Fill real data before production — legal compliance (Ley 1581 Colombia)
const COMPANY_NAME  = COMPANY_INFO.name;
const COMPANY_EMAIL = COMPANY_INFO.privacyEmail;
const COMPANY_NIT   = COMPANY_INFO.nit;

const SECTIONS = [
  {
    title: 'Marco Legal',
    content: `Esta Política de Privacidad se elabora en cumplimiento de:

• **Ley 1581 de 2012** — Ley de Protección de Datos Personales de Colombia
• **Decreto 1377 de 2013** — Por el cual se reglamenta parcialmente la Ley 1581 de 2012
• **Decreto 886 de 2014** — Registro Nacional de Bases de Datos
• **Ley 527 de 1999** — Comercio electrónico y firma digital en Colombia

${COMPANY_NAME} actúa como **responsable del tratamiento** de los datos personales de sus Usuarios (empresas y sus administradores) y como **encargado del tratamiento** de los datos personales de los clientes finales que dichos Usuarios gestionan a través de la Plataforma.`,
  },
  {
    title: 'Datos que Recopilamos',
    content: `**Datos que recopilamos directamente de los Usuarios:**

• Nombre completo y correo electrónico del administrador de la cuenta
• Nombre de la empresa y NIT (para facturación en Colombia)
• Información de pago (procesada por terceros — no almacenamos datos de tarjeta)
• Configuración de canales integrados (tokens de acceso cifrados)
• Registros de acceso: fecha/hora, IP de origen (para seguridad)

**Datos de los Usuarios Finales (gestionados por la Empresa Cliente):**

Cuando los clientes de su empresa se comunican a través de los canales integrados, la Plataforma procesa datos como nombre, número de teléfono, correo electrónico y el contenido de las conversaciones. El Usuario (Empresa Cliente) es el responsable del tratamiento de estos datos frente a sus propios clientes.

**Datos generados automáticamente:**

• Logs de actividad de la Plataforma (para soporte y seguridad)
• Métricas de uso agregadas y anonimizadas (para mejorar el producto)`,
  },
  {
    title: 'Finalidades del Tratamiento',
    content: `${COMPANY_NAME} trata los datos personales para las siguientes finalidades:

1. **Prestación del servicio**: Crear y gestionar su cuenta, procesar conversaciones, enviar notificaciones de la Plataforma.
2. **Facturación y contabilidad**: Emitir facturas electrónicas en cumplimiento de las normas de la DIAN.
3. **Soporte técnico**: Diagnosticar y resolver problemas técnicos reportados.
4. **Mejora del producto**: Análisis agregado y anonimizado del uso de la Plataforma para identificar mejoras.
5. **Comunicaciones comerciales**: Envío de novedades, actualizaciones y ofertas relacionadas con CONNEX (con posibilidad de darse de baja en cualquier momento).
6. **Cumplimiento legal**: Atender requerimientos de autoridades judiciales o administrativas colombianas.
7. **Seguridad**: Detectar y prevenir accesos no autorizados o uso fraudulento.`,
  },
  {
    title: 'Base Legal para el Tratamiento',
    content: `El tratamiento de datos personales por parte de ${COMPANY_NAME} se fundamenta en:

• **Ejecución del contrato**: Para prestar el servicio contratado (Planes de suscripción a CONNEX).
• **Consentimiento informado**: Para comunicaciones comerciales y mejora del producto. El consentimiento puede retirarse en cualquier momento.
• **Obligación legal**: Para el cumplimiento de obligaciones tributarias y atención de requerimientos de autoridades.
• **Interés legítimo**: Para la seguridad de la Plataforma y la prevención de fraude.

La base legal para el tratamiento de los datos de los Usuarios Finales es el **consentimiento** otorgado por dichos usuarios a la Empresa Cliente, quien es responsable de obtenerlo conforme a la Ley 1581 de 2012.`,
  },
  {
    title: 'Derechos del Titular (Habeas Data)',
    content: `De conformidad con la Ley 1581 de 2012, los titulares de datos personales tienen los siguientes derechos:

• **Conocer**: Acceder de forma gratuita a sus datos personales que han sido tratados.
• **Actualizar y rectificar**: Solicitar la corrección de datos inexactos, incompletos o desactualizados.
• **Suprimir**: Solicitar la eliminación de sus datos cuando no sean necesarios para las finalidades del tratamiento o cuando haya revocado el consentimiento.
• **Revocar el consentimiento**: En cualquier momento, respecto de los tratamientos basados en consentimiento.
• **Presentar quejas**: Ante la Superintendencia de Industria y Comercio (SIC) cuando considere que se han vulnerado sus derechos.

**Cómo ejercer sus derechos:**

Escribir a ${COMPANY_EMAIL} con asunto "Derechos Habeas Data" indicando: nombre completo, correo de la cuenta, tipo de solicitud y documentación que acredite su identidad. Responderemos en un plazo máximo de 10 días hábiles.`,
  },
  {
    title: 'Conservación de Datos',
    content: `Los datos personales se conservarán durante:

• **Datos de la cuenta**: Mientras dure la relación contractual y hasta 5 años adicionales por obligaciones legales colombianas.
• **Conversaciones y mensajes**: Según el plan contratado. Al cancelar la suscripción, tiene 30 días para exportar sus datos antes de que sean eliminados.
• **Logs de seguridad**: 12 meses.
• **Datos de facturación**: 5 años según el Código de Comercio colombiano.

Transcurridos los plazos anteriores, los datos serán eliminados o anonimizados de forma segura.`,
  },
  {
    title: 'Compartición con Terceros',
    content: `${COMPANY_NAME} podrá compartir datos con terceros únicamente en los siguientes casos:

• **Proveedores de servicios**: Empresas que nos prestan servicios de infraestructura cloud, procesamiento de pagos o envío de emails, bajo contratos que garantizan el mismo nivel de protección de datos.
• **Proveedores de canales**: Al integrar WhatsApp Business API (Meta), Telegram u otros canales, los datos de las conversaciones transitan por los servidores de esos proveedores conforme a sus propias políticas de privacidad.
• **Requerimientos legales**: Cuando una autoridad judicial o administrativa colombiana competente lo solicite mediante orden formal.

**No vendemos, alquilamos ni cedemos datos personales a terceros con fines comerciales.**`,
  },
  {
    title: 'Transferencias Internacionales',
    content: `${COMPANY_NAME} utiliza infraestructura cloud alojada en centros de datos que pueden estar ubicados fuera de Colombia. En tales casos:

• Los proveedores son seleccionados por cumplir estándares internacionales de seguridad (ISO 27001, SOC 2).
• Se celebran acuerdos contractuales que garantizan un nivel de protección equivalente al exigido por la Ley 1581 de 2012.
• El Usuario acepta dichas transferencias al contratar el servicio.`,
  },
  {
    title: 'Cookies y Tecnologías de Seguimiento',
    content: `La Plataforma CONNEX utiliza cookies y tecnologías similares para:

• **Sesión**: Mantener la sesión del usuario autenticado (necesarias, no desactivables).
• **Preferencias**: Recordar configuraciones de idioma y vista (funcionales).
• **Analíticas**: Medir el uso de la Plataforma de forma agregada y anonimizada (pueden desactivarse).

No utilizamos cookies de seguimiento publicitario de terceros en la Plataforma. La página de marketing puede utilizar cookies analíticas básicas.`,
  },
  {
    title: 'Seguridad de los Datos',
    content: `${COMPANY_NAME} implementa las siguientes medidas técnicas y organizativas para proteger los datos:

• Cifrado en tránsito mediante TLS 1.2 o superior
• Contraseñas almacenadas como hash bcrypt (nunca en texto plano)
• Control de acceso basado en roles (RBAC)
• Autenticación con JWT de corta duración
• Registros de auditoría de accesos
• Procedimientos de respuesta ante incidentes de seguridad

En caso de una brecha de seguridad que afecte datos personales, notificaremos a los Usuarios afectados en un máximo de 72 horas y reportaremos a la Superintendencia de Industria y Comercio conforme al Decreto 1377 de 2013.`,
  },
  {
    title: 'Modificaciones a la Política',
    content: `${COMPANY_NAME} podrá modificar esta Política de Privacidad. Los cambios sustanciales serán comunicados con al menos 15 días de anticipación por correo electrónico o aviso en la Plataforma.

El uso continuado de la Plataforma tras la fecha de vigencia de los cambios implica aceptación de la nueva Política.

Para consultas sobre esta Política: **${COMPANY_EMAIL}**`,
  },
];

// UX-APP-03 deviation (documented, not spec'd verbatim): PrivacidadPage's
// content is explicitly out of scope for this sprint, but the new PageLayout
// switched from a dark-only shell to light-default + dark:. This page's old
// classes (text-white, bg-slate-800 with no light pair) would render
// near-invisible white-on-white text in light mode — a real regression, not
// a cosmetic one. Fixed with the same mechanical class-pair migration used on
// PreciosPage: no copy or structure changes, only className light/dark pairs.
export default function PrivacidadPage({ onBack }) {
  return (
    <PageLayout title="Política de Privacidad" onBack={onBack}>
      {/* Legal disclaimer */}
      <div className="mb-8 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 rounded-xl flex items-start gap-3">
        <Scale size={16} className="text-amber-500 dark:text-amber-400 mt-0.5 shrink-0" />
        <p className="text-amber-700 dark:text-amber-300 text-sm">
          <strong>Documento semi-definitivo.</strong> Será revisado por un profesional jurídico antes del lanzamiento oficial. Los datos de la empresa son temporales.
        </p>
      </div>

      {/* Header */}
      <div className="mb-10">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-500/10 rounded-lg flex items-center justify-center">
            <Shield size={20} className="text-indigo-600 dark:text-indigo-400" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Política de Privacidad</h1>
        </div>
        <p className="text-slate-500 dark:text-slate-500 text-sm">
          <strong className="text-slate-600 dark:text-slate-400">{COMPANY_NAME}</strong> · NIT: {COMPANY_NIT}
        </p>
        <p className="text-slate-500 dark:text-slate-500 text-sm mt-1">Última actualización: {LAST_UPDATED}</p>
        <p className="text-slate-600 dark:text-slate-400 text-sm mt-4 leading-relaxed">
          En {COMPANY_NAME} tomamos muy en serio la privacidad de sus datos. Esta Política describe qué información recopilamos, cómo la usamos, cómo la protegemos y cuáles son sus derechos como titular de datos personales, de conformidad con la legislación colombiana vigente.
        </p>
      </div>

      {/* Sections */}
      <div className="space-y-8">
        {SECTIONS.map((section, idx) => (
          <div key={idx} className="border-b border-slate-200 dark:border-slate-800 pb-8">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{section.title}</h2>
            <div className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed space-y-3">
              {section.content.split('\n').map((line, i) => {
                if (!line.trim()) return null;
                if (line.startsWith('•')) {
                  const inner = line.slice(1).trim();
                  const parts = inner.split(/\*\*(.*?)\*\*/g);
                  return (
                    <p key={i} className="ml-4 flex items-start gap-1">
                      <span className="text-indigo-500 shrink-0">•</span>
                      <span>
                        {parts.map((p, j) =>
                          j % 2 === 1 ? <strong key={j} className="text-slate-900 dark:text-white">{p}</strong> : p
                        )}
                      </span>
                    </p>
                  );
                }
                if (line.match(/^\d+\./)) {
                  const parts = line.split(/\*\*(.*?)\*\*/g);
                  return (
                    <p key={i} className="ml-4">
                      {parts.map((p, j) =>
                        j % 2 === 1 ? <strong key={j} className="text-slate-900 dark:text-white">{p}</strong> : p
                      )}
                    </p>
                  );
                }
                const parts = line.split(/\*\*(.*?)\*\*/g);
                return (
                  <p key={i}>
                    {parts.map((p, j) =>
                      j % 2 === 1 ? <strong key={j} className="text-slate-900 dark:text-white">{p}</strong> : p
                    )}
                  </p>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Contact */}
      <div className="mt-10 p-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
        <h3 className="text-slate-900 dark:text-white font-semibold mb-2">Contacto — Protección de Datos</h3>
        <p className="text-slate-600 dark:text-slate-400 text-sm">
          Responsable del Tratamiento: <strong className="text-slate-900 dark:text-white">{COMPANY_NAME}</strong><br />
          Correo: <span className="text-indigo-600 dark:text-indigo-400">{COMPANY_EMAIL}</span><br />
          Asunto: "Derechos Habeas Data" o "Consulta Privacidad"
        </p>
        <p className="text-slate-500 dark:text-slate-500 text-xs mt-3">
          También puedes presentar quejas ante la Superintendencia de Industria y Comercio (SIC) — <span className="text-indigo-600 dark:text-indigo-400">www.sic.gov.co</span>
        </p>
      </div>
    </PageLayout>
  );
}
