import React from 'react';
import Accordion from '../ui/Accordion';

// Answers reflect what CONNEX actually supports today — never promise an
// integration (Salesforce, HubSpot) that only exists visually in
// IntegrationsSection but isn't wired up yet.
const FAQS = [
  {
    question: '¿CONNEX funciona con WhatsApp Business API?',
    answer:
      'Sí. CONNEX se integra directamente con WhatsApp Business Cloud API de Meta, sin necesidad de un número adicional ni de un proveedor externo.',
  },
  {
    question: '¿Cuántos agentes puede tener mi equipo?',
    answer:
      'Por ahora no hay un límite fijo de agentes por cuenta. Cada miembro del equipo tiene un rol — owner, admin, agente o viewer — con permisos distintos.',
  },
  {
    question: '¿Hay un período de prueba gratuito?',
    answer: 'Sí, 14 días gratis y sin necesidad de tarjeta de crédito para empezar a probar la plataforma.',
  },
  {
    question: '¿Mis datos están seguros?',
    answer:
      'Sí. Usamos autenticación JWT con cookies HttpOnly, contraseñas hasheadas con bcrypt y cifrado AES-256 para las credenciales sensibles almacenadas.',
  },
  {
    question: '¿Puedo cancelar en cualquier momento?',
    answer: 'Sí, puedes cancelar tu suscripción cuando quieras, sin períodos de permanencia obligatorios.',
  },
  {
    question: '¿Tiene integración con mi CRM?',
    answer:
      'CONNEX incluye su propio CRM de contactos 360° integrado. Las integraciones con CRMs externos como HubSpot o Salesforce están en nuestro roadmap de conectores.',
  },
];

// UX-APP-03: the open/close accordion mechanics moved to ui/Accordion.jsx so
// SeguridadPage's security FAQ can reuse the exact same behavior instead of a
// second hand-rolled implementation — this component now only owns the FAQ
// content and the section chrome (heading, spacing, max width).
export default function FaqSection() {
  return (
    <section className="py-16 md:py-20 px-4 sm:px-6 bg-white dark:bg-slate-900">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white">
          Preguntas frecuentes
        </h2>
        <div className="mt-10">
          <Accordion items={FAQS} idPrefix="landing-faq" />
        </div>
      </div>
    </section>
  );
}
