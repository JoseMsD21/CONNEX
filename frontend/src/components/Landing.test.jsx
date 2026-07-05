// Tests for the three findings fixed under AUDIT-MEDIO-03:
//  (a) "Ver Demo" now has a working onClick that scrolls to the Features section.
//  (b) The literal "TODO" placeholder must never be rendered in the DOM.
//  (c) The footer copyright year is computed from Date.now(), not hardcoded.
import React from 'react';
import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Landing from './Landing';

function renderLanding(props = {}) {
  return render(
    <MemoryRouter>
      <Landing {...props} />
    </MemoryRouter>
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

  test('"Ver Demo" button scrolls the Features section into view on click', () => {
    renderLanding();

    // jsdom does not implement scrollIntoView — stub it on the target element
    const featuresSection = document.getElementById('features');
    const scrollIntoViewMock = vi.fn();
    featuresSection.scrollIntoView = scrollIntoViewMock;

    fireEvent.click(screen.getByRole('button', { name: 'Ver Demo' }));

    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth' });
  });
});
