import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronUp } from 'lucide-react';

const FAQ_ANSWER_DURATION_S = 0.3;
const FAQ_ANSWER_EASE = [0.22, 1, 0.36, 1];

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

// Single question row. Only one FAQ stays open at a time — clicking an open
// question closes it, clicking a closed one opens it and closes any other.
// The answer's height/opacity is animated with AnimatePresence + Framer
// Motion's native `height: 'auto'` interpolation (no manual ref/scrollHeight
// measuring needed) — overflow-hidden on the motion wrapper keeps the answer
// text clipped cleanly while it animates in/out.
function FaqItem({ question, answer, isOpen, onToggle }) {
  const ChevronIcon = isOpen ? ChevronUp : ChevronDown;
  return (
    <div className="border-b border-slate-200 dark:border-slate-700">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-4 py-5 text-left hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
        aria-expanded={isOpen}
      >
        <span className="font-semibold text-slate-900 dark:text-white">{question}</span>
        <ChevronIcon size={18} className="shrink-0 text-slate-400" />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="answer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: FAQ_ANSWER_DURATION_S, ease: FAQ_ANSWER_EASE }}
            className="overflow-hidden"
          >
            <p className="pb-5 text-sm text-slate-500 dark:text-slate-400">{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState(null);

  const toggleFaq = (index) => {
    setOpenIndex((current) => (current === index ? null : index));
  };

  return (
    <section className="py-16 md:py-20 px-4 sm:px-6 bg-white dark:bg-slate-900">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white">
          Preguntas frecuentes
        </h2>
        <div className="mt-10">
          {FAQS.map((faq, index) => (
            <FaqItem key={faq.question} {...faq} isOpen={openIndex === index} onToggle={() => toggleFaq(index)} />
          ))}
        </div>
      </div>
    </section>
  );
}
