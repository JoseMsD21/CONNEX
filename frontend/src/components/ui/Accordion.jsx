import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronUp } from 'lucide-react';

const ANSWER_TRANSITION_DURATION_S = 0.3;
const ANSWER_TRANSITION_EASE = [0.22, 1, 0.36, 1];

// Single question row. Only one item stays open at a time — the parent
// Accordion owns which index is open and passes isOpen/onToggle down.
function AccordionItem({ question, answer, isOpen, onToggle, answerId }) {
  const ChevronIcon = isOpen ? ChevronUp : ChevronDown;
  return (
    <div className="border-b border-slate-200 dark:border-slate-700">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-4 py-5 text-left hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
        aria-expanded={isOpen}
        aria-controls={answerId}
      >
        <span className="font-semibold text-slate-900 dark:text-white">{question}</span>
        <ChevronIcon size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="answer"
            id={answerId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: ANSWER_TRANSITION_DURATION_S, ease: ANSWER_TRANSITION_EASE }}
            className="overflow-hidden"
          >
            <p className="pb-5 text-sm text-slate-500 dark:text-slate-400">{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Generic accordion extracted from landing/FaqSection.jsx (UX-APP-03) so both
// the Landing FAQ and SeguridadPage's security FAQ share one implementation
// instead of two copies of the same open/close + height animation logic.
// `items` is an array of { question, answer } objects; `idPrefix` keeps the
// generated aria-controls ids unique when multiple Accordions render on the
// same page (e.g. future pages that use more than one instance).
export default function Accordion({ items, idPrefix = 'accordion' }) {
  const [openIndex, setOpenIndex] = useState(null);

  const toggleItem = (index) => {
    setOpenIndex((current) => (current === index ? null : index));
  };

  return (
    <div>
      {items.map((item, index) => (
        <AccordionItem
          key={item.question}
          {...item}
          isOpen={openIndex === index}
          onToggle={() => toggleItem(index)}
          answerId={`${idPrefix}-answer-${index}`}
        />
      ))}
    </div>
  );
}
