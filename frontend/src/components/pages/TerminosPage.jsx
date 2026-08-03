import React from 'react';
import { AlertTriangle, Scale } from 'lucide-react';
import PageLayout from './PageLayout';
import { COMPANY_INFO } from '../../data/companyInfo';

const LAST_UPDATED = '1 de mayo de 2025';
// TODO: Fill real data before production — legal compliance (Ley 1581 Colombia)
const COMPANY_NAME    = COMPANY_INFO.name;
const COMPANY_NIT     = COMPANY_INFO.nit;
const COMPANY_ADDRESS = COMPANY_INFO.address;
const COMPANY_EMAIL   = COMPANY_INFO.legalEmail;

const SECTIONS = [
  {
    num: '1',
    title: 'Definiciones',
    content: `Para efectos de los presentes Términos y Condiciones, se entenderá por:

• **Plataforma**: El software CONNEX, disponible en formato SaaS (Software as a Service), que permite la gestión unificada de conversaciones omnichannel de atención al cliente.
• **Usuario**: Toda persona natural o jurídica que se registre y utilice la Plataforma.
• **Empresa Cliente**: La persona jurídica que contrata el servicio de CONNEX para sus operaciones de atención al cliente.
• **Agente**: Empleado o colaborador de la Empresa Cliente que opera la Plataforma.
• **Usuario Final**: El cliente del Usuario (persona que se comunica a través de los canales integrados).
• **Datos Personales**: Cualquier información vinculada o que pueda asociarse a una o varias personas naturales determinadas o determinables, en los términos de la Ley 1581 de 2012.`,
  },
  {
    num: '2',
    title: 'Objeto del Contrato',
    content: `${COMPANY_NAME} otorga al Usuario una licencia de uso no exclusiva, intransferible y revocable para acceder y utilizar la Plataforma CONNEX durante la vigencia del plan contratado.

El servicio incluye:
(a) Acceso al panel de administración y bandeja de conversaciones.
(b) Integración de los canales incluidos en el plan contratado.
(c) Almacenamiento de conversaciones e historial según los límites del plan.
(d) Soporte técnico según el SLA del plan.
(e) Actualizaciones de software incluidas en el plan.

El Usuario reconoce que la Plataforma se presta "como está" en su fase actual de desarrollo, y que algunas funcionalidades pueden estar en etapa beta.`,
  },
  {
    num: '3',
    title: 'Registro y Cuenta',
    content: `3.1 Para utilizar la Plataforma, el Usuario deberá crear una cuenta proporcionando información veraz, completa y actualizada.

3.2 El Usuario es el único responsable de mantener la confidencialidad de sus credenciales de acceso. ${COMPANY_NAME} no será responsable por accesos no autorizados derivados de la divulgación voluntaria o involuntaria de credenciales por parte del Usuario.

3.3 El Usuario debe notificar de inmediato a ${COMPANY_NAME} cualquier uso no autorizado de su cuenta al correo ${COMPANY_EMAIL}.

3.4 Una cuenta corresponde a una empresa. No está permitido compartir cuentas entre diferentes organizaciones.`,
  },
  {
    num: '4',
    title: 'Uso Permitido y Prohibido',
    content: `El Usuario se compromete a utilizar la Plataforma únicamente para fines legítimos de atención al cliente y comunicación empresarial.

**Está expresamente prohibido:**

(a) Utilizar la Plataforma para el envío masivo de mensajes no solicitados (spam).
(b) Enviar contenido ilegal, difamatorio, discriminatorio, obsceno o que vulnere derechos de terceros.
(c) Intentar acceder a áreas o funcionalidades no autorizadas de la Plataforma.
(d) Replicar, copiar, distribuir o vender el software o cualquiera de sus componentes.
(e) Utilizar la Plataforma para actividades que vulneren la legislación colombiana, incluyendo la Ley 1266 de 2008 (Habeas Data financiero) y la Ley 1581 de 2012 (Protección de Datos).
(f) Integrar canales de comunicación sin contar con los permisos legales necesarios de los proveedores respectivos (p. ej., API de WhatsApp Business de Meta).

El incumplimiento de estas prohibiciones podrá resultar en la suspensión inmediata del servicio sin derecho a reembolso.`,
  },
  {
    num: '5',
    title: 'Tarifas, Pagos y Facturación',
    content: `5.1 Los precios están disponibles en la página de Precios de la Plataforma y pueden modificarse con 30 días de anticipación.

5.2 Para clientes en Colombia, la facturación puede realizarse en pesos colombianos (COP) al valor de la TRM vigente en la fecha de facturación. La factura electrónica se emitirá según los requisitos de la DIAN.

5.3 El precio incluye el acceso a las funcionalidades del plan, pero **no incluye** el IVA del 19% vigente en Colombia, ni los costos de terceros (mensajes de WhatsApp Business API, costos de telecomunicaciones, etc.).

5.4 Los planes son de facturación mensual o anual. El plan anual otorga un descuento equivalente a 2 meses gratuitos.

5.5 El incumplimiento de pago por más de 10 días calendario podrá resultar en la suspensión del acceso. Tras 30 días de mora, ${COMPANY_NAME} se reserva el derecho de dar por terminado el contrato.

5.6 No se realizan reembolsos por períodos ya facturados, salvo en caso de falla del servicio atribuible a ${COMPANY_NAME} que supere las garantías del SLA.`,
  },
  {
    num: '6',
    title: 'Protección de Datos Personales',
    content: `6.1 ${COMPANY_NAME} actúa como **encargado del tratamiento** de los datos personales que el Usuario (como responsable del tratamiento) ingresa a la Plataforma, de conformidad con la Ley 1581 de 2012 y el Decreto 1377 de 2013.

6.2 El Usuario declara que cuenta con las autorizaciones necesarias de sus clientes finales (Usuarios Finales) para el tratamiento de sus datos personales conforme a la legislación colombiana.

6.3 ${COMPANY_NAME} implementa medidas técnicas y organizativas para proteger los datos personales, incluyendo: cifrado en tránsito (TLS), almacenamiento seguro con contraseñas hasheadas, control de acceso basado en roles y registros de auditoría.

6.4 ${COMPANY_NAME} no venderá, cederá ni compartirá datos personales de los Usuarios o sus clientes finales con terceros no autorizados, salvo por requerimiento de autoridad judicial o administrativa competente.

6.5 Para el ejercicio de derechos de acceso, rectificación, supresión, revocación del consentimiento o portabilidad, el Usuario puede escribir a ${COMPANY_EMAIL} con el asunto "Derechos ARCO".`,
  },
  {
    num: '7',
    title: 'Disponibilidad del Servicio y SLA',
    content: `7.1 ${COMPANY_NAME} se compromete a mantener una disponibilidad del servicio del 99.0% mensual para planes Básico y Profesional, y del 99.5% para planes Business y Enterprise, excluyendo:

(a) Mantenimientos programados (comunicados con 24 horas de anticipación).
(b) Fuerza mayor o caso fortuito.
(c) Fallas en servicios de terceros (Meta, operadores de telecomunicaciones, proveedores cloud).

7.2 En caso de incumplimiento del SLA, el Usuario tendrá derecho a un crédito proporcional en su siguiente factura. El crédito máximo por evento es el equivalente a 7 días del valor mensual del plan.

7.3 Los créditos deben ser solicitados dentro de los 15 días calendario siguientes al evento.`,
  },
  {
    num: '8',
    title: 'Propiedad Intelectual',
    content: `8.1 CONNEX, su logotipo, software, diseños, algoritmos y toda la propiedad intelectual asociada son de titularidad exclusiva de ${COMPANY_NAME}.

8.2 Los datos, conversaciones e información ingresados por el Usuario a la Plataforma son de propiedad del Usuario. ${COMPANY_NAME} no adquiere ningún derecho sobre el contenido generado por el Usuario.

8.3 El Usuario otorga a ${COMPANY_NAME} una licencia limitada para procesar sus datos con el único fin de prestar el servicio contratado.`,
  },
  {
    num: '9',
    title: 'Limitación de Responsabilidad',
    content: `En la máxima medida permitida por la ley colombiana:

(a) ${COMPANY_NAME} no será responsable por daños indirectos, incidentales, especiales o consecuentes, incluyendo lucro cesante, pérdida de datos o pérdida de reputación.

(b) La responsabilidad total acumulada de ${COMPANY_NAME} frente al Usuario no excederá el monto pagado por el Usuario en los 3 meses anteriores al evento que origina la reclamación.

(c) ${COMPANY_NAME} no será responsable por las conversaciones o contenidos generados por los Agentes o los Usuarios Finales.

Lo anterior no aplica en casos de dolo, culpa grave o en situaciones en las que la ley colombiana prohíba expresamente la limitación de responsabilidad.`,
  },
  {
    num: '10',
    title: 'Terminación del Contrato',
    content: `10.1 El Usuario puede cancelar su suscripción en cualquier momento desde el panel de configuración. La cancelación tiene efecto al final del período facturado.

10.2 ${COMPANY_NAME} puede suspender o terminar el servicio de manera inmediata por: (a) incumplimiento de los presentes Términos, (b) mora en el pago superior a 30 días, (c) uso fraudulento o ilegal de la Plataforma.

10.3 Tras la terminación, el Usuario tendrá 30 días para exportar sus datos. Pasado ese período, ${COMPANY_NAME} podrá eliminar definitivamente los datos asociados a la cuenta.`,
  },
  {
    num: '11',
    title: 'Ley Aplicable y Resolución de Disputas',
    content: `Los presentes Términos y Condiciones se rigen por las leyes de la República de Colombia. Las partes acuerdan que cualquier controversia derivada del presente contrato se resolverá mediante las siguientes etapas:

(a) **Negociación directa**: Las partes intentarán resolver la disputa en un plazo de 15 días hábiles.
(b) **Conciliación extrajudicial**: Si no hay acuerdo, cualquiera de las partes podrá solicitar una conciliación ante un Centro de Conciliación reconocido en Colombia.
(c) **Jurisdicción ordinaria**: Agotadas las anteriores instancias, las partes se someten a la jurisdicción de los jueces civiles de Bogotá D.C.`,
  },
  {
    num: '12',
    title: 'Modificaciones a los Términos',
    content: `${COMPANY_NAME} se reserva el derecho de modificar los presentes Términos y Condiciones. Las modificaciones serán notificadas al Usuario con al menos 15 días de anticipación mediante correo electrónico o aviso en la Plataforma.

El uso continuado de la Plataforma tras la fecha de entrada en vigencia de los cambios constituirá aceptación de los nuevos Términos.`,
  },
];

// UX-APP-03 deviation (documented, not spec'd verbatim): same reasoning as
// PrivacidadPage.jsx — content stays out of scope, only className light/dark
// pairs are added so this page isn't white-text-on-white-background under
// the new light-default PageLayout. No copy or structure changes.
export default function TerminosPage({ onBack }) {
  return (
    <PageLayout title="Términos y Condiciones" onBack={onBack}>
      {/* Legal disclaimer */}
      <div className="mb-8 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 rounded-xl flex items-start gap-3">
        <Scale size={16} className="text-amber-500 dark:text-amber-400 mt-0.5 shrink-0" />
        <p className="text-amber-700 dark:text-amber-300 text-sm">
          <strong>Documento semi-definitivo.</strong> Este documento tiene carácter informativo y será revisado por un profesional jurídico antes del lanzamiento oficial. No constituye asesoría legal.
        </p>
      </div>

      {/* Header */}
      <div className="mb-10">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-3">Términos y Condiciones de Uso</h1>
        <p className="text-slate-500 dark:text-slate-500 text-sm">
          <strong className="text-slate-600 dark:text-slate-400">{COMPANY_NAME}</strong> · NIT: {COMPANY_NIT} · {COMPANY_ADDRESS}
        </p>
        <p className="text-slate-500 dark:text-slate-500 text-sm mt-1">Última actualización: {LAST_UPDATED}</p>
        <p className="text-slate-600 dark:text-slate-400 text-sm mt-4">
          Al registrarse y utilizar la Plataforma CONNEX, el Usuario acepta los presentes Términos y Condiciones en su totalidad. Si no está de acuerdo con alguno de los términos, deberá abstenerse de usar la Plataforma.
        </p>
      </div>

      {/* Sections */}
      <div className="space-y-8">
        {SECTIONS.map((section) => (
          <div key={section.num} className="border-b border-slate-200 dark:border-slate-800 pb-8">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
              {section.num}. {section.title}
            </h2>
            <div className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed space-y-3">
              {section.content.split('\n').map((line, i) => {
                if (!line.trim()) return null;
                if (line.startsWith('•') || line.startsWith('(')) {
                  return (
                    <p key={i} className="ml-4 text-slate-600 dark:text-slate-400">
                      {line.replace(/\*\*(.*?)\*\*/g, (_, t) => t)}
                    </p>
                  );
                }
                // Bold text handling
                const parts = line.split(/\*\*(.*?)\*\*/g);
                return (
                  <p key={i}>
                    {parts.map((part, j) =>
                      j % 2 === 1 ? <strong key={j} className="text-slate-900 dark:text-white">{part}</strong> : part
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
        <h3 className="text-slate-900 dark:text-white font-semibold mb-2">Contacto Legal</h3>
        <p className="text-slate-600 dark:text-slate-400 text-sm">
          Para consultas sobre estos Términos: <span className="text-indigo-600 dark:text-indigo-400">{COMPANY_EMAIL}</span><br />
          {COMPANY_NAME} · {COMPANY_ADDRESS}
        </p>
      </div>

      <div className="mt-6 flex items-center gap-2 text-slate-400 dark:text-slate-600 text-xs">
        <AlertTriangle size={12} />
        <span>Este documento será revisado por un abogado antes del lanzamiento oficial. Los datos de la empresa son temporales.</span>
      </div>
    </PageLayout>
  );
}
