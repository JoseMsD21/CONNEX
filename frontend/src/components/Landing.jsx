import React from 'react';
import LandingNav from './landing/LandingNav';
import HeroSection from './landing/HeroSection';
import ClientLogosBar from './landing/ClientLogosBar';
import StatsSection from './landing/StatsSection';
import FeaturesSection from './landing/FeaturesSection';
import HowItWorksSection from './landing/HowItWorksSection';
import IntegrationsSection from './landing/IntegrationsSection';
import FaqSection from './landing/FaqSection';
import CtaBanner from './landing/CtaBanner';
import LandingFooter from './landing/LandingFooter';

// AUDIT-MEDIO-03(a) — scrolls smoothly to the Features section ("Ver demo en
// vivo" has no dedicated demo route yet, so it previews the product features
// instead). Defined at module scope since it doesn't depend on component state.
const scrollToFeaturesSection = () => {
  document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });
};

// Public landing page — thin orchestrator over the landing/ subcomponents.
// Section order matches docs/UX_SPEC_VISUAL_IDENTITY.md §4.2 (Testimonials
// and the announcement bar are VISUAL-06, intentionally not included yet).
export default function Landing({ onEnter = () => {} }) {
  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
      <LandingNav onEnter={onEnter} />
      <HeroSection onEnter={onEnter} onScrollToFeatures={scrollToFeaturesSection} />
      <ClientLogosBar />
      <StatsSection />
      <FeaturesSection />
      <HowItWorksSection />
      <IntegrationsSection />
      <FaqSection />
      <CtaBanner onEnter={onEnter} />
      <LandingFooter />
    </div>
  );
}
