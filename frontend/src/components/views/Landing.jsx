import React, { useState } from 'react';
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

// Public landing page — thin orchestrator over the landing/ subcomponents.
// Section order matches docs/UX_SPEC_VISUAL_06_LANDING_ADVANCED.md §0.1.
export default function Landing({ onEnter = () => {} }) {
  const [isAnnouncementBarVisible, setIsAnnouncementBarVisible] = useState(
    () => sessionStorage.getItem(ANNOUNCEMENT_BAR_STORAGE_KEY) !== 'true'
  );
  const [isDemoVideoOpen, setIsDemoVideoOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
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
