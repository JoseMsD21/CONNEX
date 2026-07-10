// Tests for role-based filtering in Sidebar.jsx (AUDIT-ALTO-07 Parte A).
// The 'automations' nav item is adminOnly:true per docs/ROLES_AND_PERMISSIONS.md
// §4 ("Configurar IA y workflows: owner/admin únicamente") — it must be hidden
// for 'agent' and 'viewer' roles and visible for 'admin' and 'owner'.
import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// authService.getUser() is mocked per-test via mockReturnValue to control tenantRole.
const mockGetUser = vi.fn();
vi.mock('../../services/authService', () => ({
  default: {
    getUser: (...args) => mockGetUser(...args),
  },
}));

// SettingsContext wrapper — Sidebar only needs t() and settings from this hook.
vi.mock('../../context/SettingsContext', () => ({
  useSettings: vi.fn(() => ({
    t: (key) => key,
    settings: { companyName: 'Test Tenant' },
  })),
}));

import Sidebar from './Sidebar';

function renderSidebar(props = {}) {
  return render(
    <Sidebar
      setCurrentView={vi.fn()}
      currentView="inbox"
      onLogout={vi.fn()}
      isOpen={true}
      onClose={vi.fn()}
      {...props}
    />
  );
}

describe('Sidebar role-based filtering', () => {
  beforeEach(() => {
    mockGetUser.mockReset();
  });

  test('hides the "automations" item for a viewer role', () => {
    mockGetUser.mockReturnValue({ tenantRole: 'viewer' });
    renderSidebar();
    expect(screen.queryByText('nav.automations')).not.toBeInTheDocument();
    // Non-restricted items remain visible for viewer
    expect(screen.getByText('nav.inbox')).toBeInTheDocument();
    expect(screen.getByText('nav.reports')).toBeInTheDocument();
  });

  test('hides the "automations" item for an agent role', () => {
    mockGetUser.mockReturnValue({ tenantRole: 'agent' });
    renderSidebar();
    expect(screen.queryByText('nav.automations')).not.toBeInTheDocument();
  });

  test('shows the "automations" item for an admin role', () => {
    mockGetUser.mockReturnValue({ tenantRole: 'admin' });
    renderSidebar();
    expect(screen.getByText('nav.automations')).toBeInTheDocument();
  });

  test('shows the "automations" item for an owner role', () => {
    mockGetUser.mockReturnValue({ tenantRole: 'owner' });
    renderSidebar();
    expect(screen.getByText('nav.automations')).toBeInTheDocument();
  });

  test('falls back to the most restrictive role (viewer) when tenantRole is missing', () => {
    mockGetUser.mockReturnValue(null);
    renderSidebar();
    expect(screen.queryByText('nav.automations')).not.toBeInTheDocument();
  });
});
