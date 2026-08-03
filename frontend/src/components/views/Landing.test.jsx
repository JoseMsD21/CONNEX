// Tests for the three findings fixed under AUDIT-MEDIO-03:
//  (a) "Ver Demo" now has a working onClick that scrolls to the Features section.
//  (b) The literal "TODO" placeholder must never be rendered in the DOM.
//  (c) The footer copyright year is computed from Date.now(), not hardcoded.
import React from 'react';
import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Landing from './Landing';
import { ThemeProvider } from '../../context/ThemeContext';

// Landing now renders <ThemeToggle />, which reads ThemeContext via useTheme() —
// the provider must wrap it here just like index.jsx wraps the real app.
// UX-APP-04: Landing also renders <Helmet> (via useSEO()) for meta tags and
// JSON-LD — react-helmet-async requires a HelmetProvider ancestor or it
// throws, so it's added here matching the real provider tree in index.jsx.
function renderLanding(props = {}) {
  return render(
    <HelmetProvider>
      <ThemeProvider>
        <MemoryRouter>
          <Landing {...props} />
        </MemoryRouter>
      </ThemeProvider>
    </HelmetProvider>
  );
}

describe('Landing', () => {
  test('never renders the literal "TODO" placeholder string in the DOM', () => {
    renderLanding();
    expect(document.body.textContent).not.toMatch(/TODO/);
  });

  test('renders a footer copyright year computed from the current date', () => {
    renderLanding();
    const currentYear = new Date().getFullYear();
    expect(screen.getByText(new RegExp(`© ${currentYear} CONNEX`))).toBeInTheDocument();
  });

  // VISUAL-06 rewired "Ver demo en vivo" from scrollToFeaturesSection to
  // opening DemoVideoModal — the original AUDIT-MEDIO-03(a) scroll behavior
  // moved to AnnouncementBar's CTA instead (see next test).
  test('"Ver demo en vivo" button opens the demo video modal on click', () => {
    renderLanding();

    expect(screen.queryByRole('dialog', { name: /Demo de CONNEX/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ver demo en vivo/i }));

    expect(screen.getByRole('dialog', { name: /Demo de CONNEX/i })).toBeInTheDocument();
  });

  test('AnnouncementBar CTA scrolls the Features section into view on click', () => {
    renderLanding();

    // jsdom does not implement scrollIntoView — stub it on the target element
    const featuresSection = document.getElementById('features');
    const scrollIntoViewMock = vi.fn();
    featuresSection.scrollIntoView = scrollIntoViewMock;

    fireEvent.click(screen.getByRole('button', { name: /CONNEX v2 ya disponible/i }));

    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth' });
  });
});
