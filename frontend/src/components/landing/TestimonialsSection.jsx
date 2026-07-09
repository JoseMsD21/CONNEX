import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Quote, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const DESKTOP_BREAKPOINT_QUERY = '(min-width: 1024px)';
const DESKTOP_VISIBLE_COUNT = 3;
const MOBILE_VISIBLE_COUNT = 1;
const TESTIMONIALS_AUTO_ADVANCE_MS = 5000;
const TESTIMONIALS_DRAG_THRESHOLD_PX = 80;
const TESTIMONIALS_DRAG_ELASTIC = 0.2;
const TESTIMONIALS_TRANSITION_DURATION_S = 0.4;
const TESTIMONIALS_EASE = [0.22, 1, 0.36, 1];
const SCROLL_VIEWPORT = { once: true, margin: '-50px' };

const sectionFadeVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

// Whole visible window slides together as one block (ventana deslizante) —
// simpler and more robust than animating each card independently.
const trackSlideVariants = {
  hidden: (direction) => ({ opacity: 0, x: direction > 0 ? 40 : -40 }),
  visible: { opacity: 1, x: 0 },
  exit: (direction) => ({ opacity: 0, x: direction > 0 ? -40 : 40 }),
};

// Testimonios ficticios — reutilizan las mismas 6 empresas placeholder de
// ClientLogosBar.jsx (ver docs/PENDING.md § Cambios Temporales). Reemplazar
// por testimonios reales cuando existan clientes dispuestos a dar su nombre.
const TESTIMONIALS = [
  {
    name: 'Camila Rojas',
    role: 'Jefe de Atención al Cliente',
    company: 'Nortex',
    quote:
      'Desde que migramos a CONNEX bajamos el tiempo de primera respuesta de 12 minutos a menos de 2. El equipo por fin ve todo en un solo lugar.',
  },
  {
    name: 'Andrés Salazar',
    role: 'Fundador',
    company: 'Vela Labs',
    quote:
      'Somos un equipo pequeño, pero con CONNEX respondemos como si fuéramos el doble. Las automatizaciones nos quitaron el trabajo repetitivo.',
  },
  {
    name: 'Mariana Restrepo',
    role: 'Directora de Operaciones',
    company: 'Aurora Retail',
    quote:
      'Antes perdíamos pedidos entre WhatsApp y correo. Con el inbox unificado de CONNEX no se nos escapa una conversación.',
  },
  {
    name: 'Julián Vargas',
    role: 'Gerente de Servicio al Cliente',
    company: 'Kompas',
    quote:
      'La IA sugiere respuestas tan afinadas que nuestros agentes nuevos rinden como si llevaran meses en el equipo.',
  },
  {
    name: 'Laura Gómez',
    role: 'Coordinadora de Soporte',
    company: 'Riko',
    quote: 'Los reportes en tiempo real nos permitieron detectar cuellos de botella que llevábamos meses sin ver.',
  },
  {
    name: 'Santiago Duarte',
    role: 'Head of CX',
    company: 'Zentra',
    quote:
      'Implementar CONNEX tomó menos de una semana y el equipo lo adoptó sin fricción. Justo lo que necesitábamos.',
  },
];

// Fixed rotation within the already-approved indigo/violet palette — no new
// colors introduced.
const AVATAR_GRADIENTS = [
  'from-indigo-500 to-indigo-700',
  'from-violet-500 to-indigo-600',
  'from-indigo-400 to-violet-600',
  'from-indigo-600 to-violet-500',
  'from-violet-400 to-indigo-500',
  'from-indigo-500 to-violet-400',
];

function getInitials(fullName) {
  const parts = fullName.trim().split(' ');
  const firstInitial = parts[0]?.[0] ?? '';
  const lastInitial = parts[parts.length - 1]?.[0] ?? '';
  return `${firstInitial}${lastInitial}`.toUpperCase();
}

// Runs the auto-advance interval, paused while the pointer hovers the
// carousel or a drag gesture is in progress. Depending on activeIndex means
// ANY change of slide — automatic or manual (dot, arrow, drag) — restarts
// the full 5s window instead of letting a stale timer fire seconds later
// and revert the user's own selection (see bug found in VISUAL-06 QA pass).
// Split out from useTestimonialsCarousel to keep that hook under the
// project's 30-line function limit.
function useAutoAdvance(isPaused, activeIndex, setActiveIndex, setDirection) {
  useEffect(() => {
    if (isPaused) return undefined;
    const intervalId = setInterval(() => {
      setDirection(1);
      setActiveIndex((current) => (current + 1) % TESTIMONIALS.length);
    }, TESTIMONIALS_AUTO_ADVANCE_MS);
    return () => clearInterval(intervalId);
  }, [isPaused, activeIndex, setActiveIndex, setDirection]);
}

// Centralizes all carousel state/logic so the render tree below stays a
// thin set of small, focused components.
function useTestimonialsCarousel() {
  const isDesktop = useMediaQuery(DESKTOP_BREAKPOINT_QUERY);
  const visibleCount = isDesktop ? DESKTOP_VISIBLE_COUNT : MOBILE_VISIBLE_COUNT;
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useAutoAdvance(isPaused || isDragging, activeIndex, setActiveIndex, setDirection);

  const goTo = (nextIndex) => {
    setDirection(nextIndex > activeIndex ? 1 : -1);
    setActiveIndex(nextIndex);
  };
  const goToNext = () => goTo((activeIndex + 1) % TESTIMONIALS.length);
  const goToPrev = () => goTo((activeIndex - 1 + TESTIMONIALS.length) % TESTIMONIALS.length);
  const handleDragStart = () => setIsDragging(true);
  const handleDragEnd = (_event, info) => {
    setIsDragging(false);
    if (info.offset.x < -TESTIMONIALS_DRAG_THRESHOLD_PX) goToNext();
    else if (info.offset.x > TESTIMONIALS_DRAG_THRESHOLD_PX) goToPrev();
  };

  const visibleTestimonials = Array.from(
    { length: visibleCount },
    (_, i) => TESTIMONIALS[(activeIndex + i) % TESTIMONIALS.length]
  );

  return {
    isDesktop,
    activeIndex,
    direction,
    visibleTestimonials,
    goTo,
    goToNext,
    goToPrev,
    handleDragStart,
    handleDragEnd,
    setIsPaused,
  };
}

function TestimonialAvatar({ name, avatarIndex }) {
  const gradientClass = AVATAR_GRADIENTS[avatarIndex % AVATAR_GRADIENTS.length];
  return (
    <div
      className={`w-11 h-11 rounded-full flex items-center justify-center text-white font-semibold text-sm shrink-0 bg-gradient-to-br ${gradientClass}`}
    >
      {getInitials(name)}
    </div>
  );
}

function TestimonialCard({ testimonial, avatarIndex, isDesktop }) {
  return (
    <div
      className={`bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6 flex flex-col h-full ${
        isDesktop ? 'flex-1' : 'w-full'
      }`}
    >
      <Quote size={28} className="text-indigo-200 dark:text-indigo-900/50 mb-3" aria-hidden="true" />
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">{testimonial.quote}</p>
      <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-700/60">
        <div className="flex items-center gap-3">
          <TestimonialAvatar name={testimonial.name} avatarIndex={avatarIndex} />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{testimonial.name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {testimonial.role} · {testimonial.company}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// Necessary for accessibility — drag is not operable by keyboard or screen
// readers, so these arrows are the equivalent mechanism, not decoration.
function TestimonialArrow({ direction, onClick }) {
  const Icon = direction === 'prev' ? ChevronLeft : ChevronRight;
  const positionClass = direction === 'prev' ? '-left-5' : '-right-5';
  const label = direction === 'prev' ? 'Testimonio anterior' : 'Testimonio siguiente';
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`hidden lg:flex absolute top-1/2 -translate-y-1/2 ${positionClass} w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm items-center justify-center text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-300 dark:hover:border-indigo-500 transition-colors`}
    >
      <Icon size={18} />
    </button>
  );
}

// Elongated active dot (w-6) instead of just a color change — more legible
// as a "current" indicator than a color-only state.
function TestimonialDots({ activeIndex, onSelect }) {
  return (
    <div className="flex items-center justify-center gap-2 mt-8">
      {TESTIMONIALS.map((testimonial, index) => (
        <button
          key={testimonial.name}
          aria-label={`Ir al testimonio ${index + 1}`}
          onClick={() => onSelect(index)}
          className={
            index === activeIndex
              ? 'w-6 h-2 rounded-full bg-indigo-600 transition-all duration-200'
              : 'w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 transition-all duration-200'
          }
        />
      ))}
    </div>
  );
}

// The currently-visible window of cards, animated as a single sliding block
// keyed on activeIndex — AnimatePresence swaps the whole block, not
// individual cards, when the index changes.
function TestimonialTrack({ activeIndex, direction, visibleTestimonials, isDesktop, onDragStart, onDragEnd }) {
  return (
    <AnimatePresence mode="popLayout" custom={direction}>
      <motion.div
        key={activeIndex}
        custom={direction}
        variants={trackSlideVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        transition={{ duration: TESTIMONIALS_TRANSITION_DURATION_S, ease: TESTIMONIALS_EASE }}
        drag="x"
        dragElastic={TESTIMONIALS_DRAG_ELASTIC}
        dragConstraints={{ left: 0, right: 0 }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        className={isDesktop ? 'flex gap-6 items-stretch' : 'flex'}
      >
        {visibleTestimonials.map((testimonial, i) => (
          <TestimonialCard
            key={testimonial.name}
            testimonial={testimonial}
            avatarIndex={(activeIndex + i) % TESTIMONIALS.length}
            isDesktop={isDesktop}
          />
        ))}
      </motion.div>
    </AnimatePresence>
  );
}

function TestimonialsCarousel() {
  const carousel = useTestimonialsCarousel();

  return (
    <div
      className="max-w-5xl mx-auto mt-12 relative"
      onMouseEnter={() => carousel.setIsPaused(true)}
      onMouseLeave={() => carousel.setIsPaused(false)}
    >
      <TestimonialArrow direction="prev" onClick={carousel.goToPrev} />
      <TestimonialArrow direction="next" onClick={carousel.goToNext} />
      <TestimonialTrack
        activeIndex={carousel.activeIndex}
        direction={carousel.direction}
        visibleTestimonials={carousel.visibleTestimonials}
        isDesktop={carousel.isDesktop}
        onDragStart={carousel.handleDragStart}
        onDragEnd={carousel.handleDragEnd}
      />
      <TestimonialDots activeIndex={carousel.activeIndex} onSelect={carousel.goTo} />
    </div>
  );
}

// Fades in once on scroll (SCROLL_VIEWPORT, same pattern as the rest of the
// landing). Auto-advance starts from mount regardless of scroll position —
// handled inside useTestimonialsCarousel, not gated by whileInView.
export default function TestimonialsSection() {
  return (
    <motion.section
      className="py-16 md:py-20 px-4 sm:px-6 bg-white dark:bg-slate-900"
      variants={sectionFadeVariants}
      initial="hidden"
      whileInView="visible"
      viewport={SCROLL_VIEWPORT}
      transition={{ duration: TESTIMONIALS_TRANSITION_DURATION_S, ease: TESTIMONIALS_EASE }}
    >
      <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white">
        Lo que dicen nuestros clientes
      </h2>
      <p className="mt-3 text-center text-slate-500 dark:text-slate-400">Equipos reales, resultados reales</p>
      <TestimonialsCarousel />
    </motion.section>
  );
}
