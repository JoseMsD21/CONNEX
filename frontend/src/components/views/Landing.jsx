import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import useSEO, { SITE_BASE_URL } from '../../hooks/useSEO';
import AnnouncementBar, { ANNOUNCEMENT_BAR_STORAGE_KEY } from '../landing/AnnouncementBar';
import LandingNav from '../landing/LandingNav';
import HeroSection from '../landing/HeroSection';
import ClientLogosBar from '../landing/ClientLogosBar';
import StatsSection from '../landing/StatsSection';
import FeaturesSection from '../landing/FeaturesSection';
import HowItWorksSection from '../landing/HowItWorksSection';
import IntegrationsSection from '../landing/IntegrationsSection';
import TestimonialsSection from '../landing/TestimonialsSection';
import CaseStudiesSection from '../landing/CaseStudiesSection';
import FaqSection from '../landing/FaqSection';
import CtaBanner from '../landing/CtaBanner';
import LandingFooter from '../landing/LandingFooter';
import DemoVideoModal from '../landing/DemoVideoModal';

// AUDIT-MEDIO-03(a) — scrolls smoothly to the Features section. Originally
// wired to the Hero's "Ver demo en vivo" button (no dedicated demo route
// existed yet); VISUAL-06 moved that button to open DemoVideoModal instead
// and reassigned this handler to AnnouncementBar's CTA, for the same
// reason: no dedicated "/novedades" changelog route exists yet, so it
// previews the product features instead of inventing one. Defined at
// module scope since it doesn't depend on component state.
const scrollToFeaturesSection = () => {
  document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });
};

const LANDING_SEO_DESCRIPTION =
  'Unifica WhatsApp, Telegram, Instagram, Facebook Messenger y Email en una sola bandeja de entrada, con sugerencias de respuesta por IA, CRM 360° y reportes en tiempo real. Hecho para equipos de atención al cliente en Colombia y Latinoamérica.';

// Schema.org Organization markup — only fields CONNEX can actually verify.
// `sameAs` (social profile URLs) is intentionally omitted: LandingFooter
// renders every social link through SocialLinks.jsx as disabled because no
// real profile exists yet (see docs/PENDING.md). Declaring fictional URLs
// here would mislead search crawlers instead of just the UI.
const ORGANIZATION_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'CONNEX',
  url: SITE_BASE_URL,
  logo: `${SITE_BASE_URL}/favicon.svg`,
  description: LANDING_SEO_DESCRIPTION,
  contactPoint: {
    '@type': 'ContactPoint',
    // Mirrors the real general-contact address already shown to users on
    // ContactoPage.jsx (MAILTO_RECIPIENT) — not the DEMO/TODO-flagged
    // entries in data/companyInfo.js (legalEmail, nit, address, phone),
    // which aren't real yet and have no place in structured data.
    email: 'hola@connex.io',
    contactType: 'customer service',
  },
};

// Public landing page — thin orchestrator over the landing/ subcomponents.
// Section order matches docs/UX_SPEC_VISUAL_06_LANDING_ADVANCED.md §0.1.
export default function Landing({ onEnter = () => {} }) {
  const [isAnnouncementBarVisible, setIsAnnouncementBarVisible] = useState(
    () => sessionStorage.getItem(ANNOUNCEMENT_BAR_STORAGE_KEY) !== 'true'
  );
  const [isDemoVideoOpen, setIsDemoVideoOpen] = useState(false);
  const seoTags = useSEO({
    title: 'CONNEX — Plataforma Omnichannel de Atención al Cliente con IA',
    description: LANDING_SEO_DESCRIPTION,
    url: '/',
  });

  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
      {seoTags}
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(ORGANIZATION_JSON_LD)}</script>
      </Helmet>
      <AnnouncementBar
        isVisible={isAnnouncementBarVisible}
        onCtaClick={scrollToFeaturesSection}
        onClose={() => setIsAnnouncementBarVisible(false)}
      />
      <LandingNav onEnter={onEnter} announcementBarVisible={isAnnouncementBarVisible} />
      <HeroSection onEnter={onEnter} onOpenDemoVideo={() => setIsDemoVideoOpen(true)} />
      <ClientLogosBar />
      <StatsSection />
      <FeaturesSection />
      <HowItWorksSection />
      <IntegrationsSection />
      <TestimonialsSection />
      <CaseStudiesSection />
      <FaqSection />
      <CtaBanner onEnter={onEnter} />
      <LandingFooter />
      <DemoVideoModal isOpen={isDemoVideoOpen} onClose={() => setIsDemoVideoOpen(false)} />
    </div>
  );
}
