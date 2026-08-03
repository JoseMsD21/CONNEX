import React, { useState } from 'react';
import { Mail, Phone, MapPin, MessageCircle, Clock } from 'lucide-react';
import PageLayout from './PageLayout';
import SocialLinks from '../ui/SocialLinks';
import { COMPANY_INFO } from '../../data/companyInfo';

const MAILTO_RECIPIENT = 'hola@connex.io';
const MIN_NAME_LENGTH = 2;
const MIN_MESSAGE_LENGTH = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CONTACT_TYPE_LABELS = {
  soporte: 'Soporte técnico',
  ventas: 'Información comercial / Demo',
  facturacion: 'Facturación',
  seguridad: 'Seguridad',
  otro: 'Otro',
};

// NOTE: contact addresses/numbers below still need confirmation that they are
// real and actively monitored before production launch (same pre-launch caveat
// PrivacidadPage.jsx/TerminosPage.jsx already carry for their own company
// data) — internal note only, not shown in the public UI.
const CONTACT_INFO = [
  { icon: Mail, label: 'Email general', value: 'hola@connex.io', desc: 'Respondemos en menos de 24 horas hábiles' },
  { icon: Mail, label: 'Soporte técnico', value: 'soporte@connex.io', desc: 'Para problemas técnicos y accesos' },
  { icon: Mail, label: 'Seguridad', value: 'seguridad@connex.io', desc: 'Para reportar vulnerabilidades o incidentes' },
  { icon: Phone, label: 'Teléfono', value: COMPANY_INFO.phone, desc: 'Lunes a viernes, 8am – 6pm (UTC-5)' },
  { icon: MessageCircle, label: 'WhatsApp', value: COMPANY_INFO.phone, desc: 'Soporte rápido por WhatsApp' },
  { icon: MapPin, label: 'Dirección', value: COMPANY_INFO.address, desc: 'Reuniones presenciales con previo agendamiento' },
];

const SUPPORT_TIERS = [
  { plan: 'Básico', channel: 'Email', sla: '48 horas hábiles' },
  { plan: 'Profesional', channel: 'Email + Chat', sla: '8 horas hábiles' },
  { plan: 'Business', channel: 'Email + Chat + Teléfono', sla: '4 horas hábiles' },
  { plan: 'Enterprise', channel: 'Todos los canales + Gerente dedicado', sla: '1 hora' },
];

// Same "Dónde operamos" copy as AcercaDePage.jsx's location card — reused
// verbatim so both pages state the exact same thing about where CONNEX operates.
const LOCATION_TITLE = 'Bogotá, Colombia';
const LOCATION_DESC = 'Nacimos en Colombia y pensamos desde Colombia. Entendemos los tiempos de respuesta de los bancos locales, las integraciones con plataformas colombianas y la normativa del país.';

function buildMailtoHref({ name, email, company, type, message }) {
  const subject = encodeURIComponent(`[${CONTACT_TYPE_LABELS[type]}] Contacto desde connex.io — ${name}`);
  const body = encodeURIComponent(
    `Nombre: ${name}\nEmail: ${email}\nEmpresa: ${company || '(no indicada)'}\n\n${message}`
  );
  return `mailto:${MAILTO_RECIPIENT}?subject=${subject}&body=${body}`;
}

// Field-level validators. Each returns an error message or '' when valid.
function validateField(field, value) {
  if (field === 'name') {
    return value.trim().length >= MIN_NAME_LENGTH ? '' : `El nombre debe tener al menos ${MIN_NAME_LENGTH} caracteres.`;
  }
  if (field === 'email') {
    return EMAIL_REGEX.test(value.trim()) ? '' : 'Ingresa un email válido.';
  }
  if (field === 'message') {
    return value.trim().length >= MIN_MESSAGE_LENGTH ? '' : `El mensaje debe tener al menos ${MIN_MESSAGE_LENGTH} caracteres.`;
  }
  return '';
}

const VALIDATED_FIELDS = ['name', 'email', 'message'];
const INITIAL_FORM = { name: '', email: '', company: '', message: '', type: 'soporte' };

// Owns all form state, validation and the mailto submit — kept separate from
// rendering so ContactForm below stays focused on markup.
function useContactForm() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [touched, setTouched] = useState({});
  const [sent, setSent] = useState(false);

  const errors = VALIDATED_FIELDS.reduce((acc, field) => {
    acc[field] = validateField(field, form[field]);
    return acc;
  }, {});
  const hasErrors = VALIDATED_FIELDS.some((field) => errors[field]);

  const handleChange = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const handleBlur = (field) => () => setTouched((prev) => ({ ...prev, [field]: true }));

  const handleSubmit = (e) => {
    e.preventDefault();
    setTouched({ name: true, email: true, message: true });
    if (hasErrors) return;
    window.location.href = buildMailtoHref(form);
    setSent(true);
  };

  const reset = () => {
    setForm(INITIAL_FORM);
    setTouched({});
    setSent(false);
  };

  return { form, errors, touched, hasErrors, sent, handleChange, handleBlur, handleSubmit, reset };
}

function ContactChannelsList() {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-5">Canales de contacto</h2>
      {CONTACT_INFO.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.label} className="flex items-start gap-4 p-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
            <div className="w-9 h-9 bg-indigo-50 dark:bg-indigo-500/10 rounded-lg flex items-center justify-center shrink-0">
              <Icon size={17} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-slate-500 dark:text-slate-400 text-xs">{item.label}</p>
              <p className="text-slate-900 dark:text-white font-medium text-sm truncate">{item.value}</p>
              <p className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">{item.desc}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const FIELD_INPUT_CLASSES = 'w-full px-4 py-3 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-slate-900 dark:text-white text-sm placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors';

function FieldError({ id, message }) {
  if (!message) return null;
  return <p id={id} className="text-red-500 dark:text-red-400 text-xs mt-1">{message}</p>;
}

function TextField({ field, label, type = 'text', value, error, touched, onChange, onBlur, placeholder }) {
  const inputId = `contact-${field}`;
  const errorId = `${inputId}-error`;
  const showError = touched && error;
  return (
    <div>
      <label htmlFor={inputId} className="text-slate-500 dark:text-slate-400 text-xs mb-1 block">{label}</label>
      <input
        id={inputId}
        type={type}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-invalid={showError ? 'true' : 'false'}
        aria-describedby={showError ? errorId : undefined}
        className={FIELD_INPUT_CLASSES}
      />
      {showError && <FieldError id={errorId} message={error} />}
    </div>
  );
}

function ConfirmationPanel({ onReset }) {
  return (
    <div className="p-6 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700 rounded-xl text-center">
      <p className="text-emerald-600 dark:text-emerald-400 font-semibold mb-2">Correo listo para enviar</p>
      <p className="text-slate-500 dark:text-slate-400 text-sm">
        Se abrió tu cliente de correo con el mensaje listo para enviar. Si no se abrió automáticamente, escríbenos directamente a hola@connex.io.
      </p>
      <button onClick={onReset} className="mt-4 text-indigo-600 dark:text-indigo-400 text-sm hover:text-indigo-500 dark:hover:text-indigo-300">
        Enviar otro mensaje
      </button>
    </div>
  );
}

function ContactForm() {
  const { form, errors, touched, hasErrors, sent, handleChange, handleBlur, handleSubmit, reset } = useContactForm();

  return (
    <div>
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-5">Escríbenos directamente</h2>
      {sent ? (
        <ConfirmationPanel onReset={reset} />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <TextField field="name" label="Nombre" value={form.name} error={errors.name} touched={touched.name} onChange={handleChange('name')} onBlur={handleBlur('name')} placeholder="Tu nombre" />
          <TextField field="email" label="Email" type="email" value={form.email} error={errors.email} touched={touched.email} onChange={handleChange('email')} onBlur={handleBlur('email')} placeholder="tu@empresa.com" />
          <div>
            <label htmlFor="contact-company" className="text-slate-500 dark:text-slate-400 text-xs mb-1 block">Empresa</label>
            <input id="contact-company" value={form.company} onChange={handleChange('company')} className={FIELD_INPUT_CLASSES} placeholder="Nombre de tu empresa" />
          </div>
          <div>
            <label htmlFor="contact-type" className="text-slate-500 dark:text-slate-400 text-xs mb-1 block">Tipo de consulta</label>
            <select id="contact-type" value={form.type} onChange={handleChange('type')} className={FIELD_INPUT_CLASSES}>
              {Object.entries(CONTACT_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="contact-message" className="text-slate-500 dark:text-slate-400 text-xs mb-1 block">Mensaje</label>
            <textarea
              id="contact-message"
              value={form.message}
              onChange={handleChange('message')}
              onBlur={handleBlur('message')}
              rows={4}
              aria-invalid={touched.message && errors.message ? 'true' : 'false'}
              aria-describedby={touched.message && errors.message ? 'contact-message-error' : undefined}
              className={`${FIELD_INPUT_CLASSES} resize-none`}
              placeholder="Cuéntanos en qué podemos ayudarte..."
            />
            {touched.message && <FieldError id="contact-message-error" message={errors.message} />}
          </div>
          <button
            type="submit"
            disabled={hasErrors}
            aria-disabled={hasErrors ? 'true' : 'false'}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition-colors"
          >
            Abrir en mi correo →
          </button>
        </form>
      )}
    </div>
  );
}

function LocationCard() {
  return (
    <div className="p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl flex items-start gap-4">
      <div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-500/10 rounded-lg flex items-center justify-center shrink-0">
        <MapPin size={20} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
      </div>
      <div>
        <h3 className="text-slate-900 dark:text-white font-semibold mb-1">{LOCATION_TITLE}</h3>
        <p className="text-slate-500 dark:text-slate-400 text-sm">{LOCATION_DESC}</p>
      </div>
    </div>
  );
}

function SocialSection() {
  return (
    <div className="mt-8 flex items-center justify-center gap-3">
      <span className="text-slate-500 dark:text-slate-400 text-sm">Síguenos:</span>
      <SocialLinks />
    </div>
  );
}

function SlaTable() {
  return (
    <div>
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-5 flex items-center gap-2">
        <Clock size={18} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
        SLA por plan
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-left">
              <th scope="col" className="pb-3 pr-6">Plan</th>
              <th scope="col" className="pb-3 pr-6">Canales de soporte</th>
              <th scope="col" className="pb-3">Tiempo de respuesta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {SUPPORT_TIERS.map((row) => (
              <tr key={row.plan}>
                <td className="py-3 pr-6 text-slate-900 dark:text-white font-medium">{row.plan}</td>
                <td className="py-3 pr-6 text-slate-500 dark:text-slate-400">{row.channel}</td>
                <td className="py-3 text-slate-500 dark:text-slate-400">{row.sla}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ContactoPage({ onBack }) {
  return (
    <PageLayout title="Contacto" onBack={onBack}>
      <div className="text-center mb-12">
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-4">¿Cómo podemos ayudarte?</h1>
        <p className="text-slate-500 dark:text-slate-400 text-lg max-w-xl mx-auto">
          Nuestro equipo está listo para ayudarte con demos, integraciones, soporte técnico y preguntas comerciales.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-14">
        <ContactChannelsList />
        <ContactForm />
      </div>

      <div className="mb-14">
        <LocationCard />
        <SocialSection />
      </div>

      <SlaTable />
    </PageLayout>
  );
}
