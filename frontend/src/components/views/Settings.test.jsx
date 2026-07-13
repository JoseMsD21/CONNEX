// Tests for the 'kb-training' nav item added to Settings.jsx (Phase 6B).
// Rather than rendering the full Settings component (which pulls in a dozen
// services: authService, notificationsService, tenantMembersService,
// apiTokensService, businessHoursService, billingService, aiService,
// ChannelCatalogPage, etc.), these tests exercise the exported pure helpers
// (NAV_GROUPS, buildVisibleGroups) directly — the same approach a full render
// would ultimately be checking, without the fragility of mocking every
// unrelated service just to prove one nav item's visibility.
import { describe, test, expect } from 'vitest';
import { NAV_GROUPS, buildVisibleGroups } from './Settings';

describe('Settings — kb-training nav item (Phase 6B)', () => {
  test('is defined in the automatizacion group, adminOnly, between ai and quick-replies', () => {
    const group = NAV_GROUPS.find((g) => g.id === 'automatizacion');
    const ids = group.items.map((item) => item.id);

    expect(ids).toContain('kb-training');
    expect(ids.indexOf('kb-training')).toBeGreaterThan(ids.indexOf('ai'));
    expect(ids.indexOf('kb-training')).toBeLessThan(ids.indexOf('quick-replies'));

    const kbItem = group.items.find((item) => item.id === 'kb-training');
    expect(kbItem.adminOnly).toBe(true);
    expect(kbItem.label).toBe('Base de Conocimiento IA');
  });

  test('buildVisibleGroups hides kb-training for agent/viewer roles (isAdminOrOwner=false)', () => {
    const visible = buildVisibleGroups(false);
    const automationGroup = visible.find((g) => g.id === 'automatizacion');
    const ids = automationGroup ? automationGroup.items.map((item) => item.id) : [];
    expect(ids).not.toContain('kb-training');
  });

  test('buildVisibleGroups shows kb-training for admin/owner roles (isAdminOrOwner=true)', () => {
    const visible = buildVisibleGroups(true);
    const automationGroup = visible.find((g) => g.id === 'automatizacion');
    const ids = automationGroup.items.map((item) => item.id);
    expect(ids).toContain('kb-training');
  });
});

describe('Settings — assignment nav item (COMP-05)', () => {
  test('is defined in the workspace group, adminOnly, between business-hours and team', () => {
    const group = NAV_GROUPS.find((g) => g.id === 'workspace');
    const ids = group.items.map((item) => item.id);

    expect(ids).toContain('assignment');
    expect(ids.indexOf('assignment')).toBeGreaterThan(ids.indexOf('business-hours'));
    expect(ids.indexOf('assignment')).toBeLessThan(ids.indexOf('team'));

    const assignmentItem = group.items.find((item) => item.id === 'assignment');
    expect(assignmentItem.adminOnly).toBe(true);
    expect(assignmentItem.label).toBe('Asignación');
  });

  test('buildVisibleGroups hides assignment for agent/viewer roles (isAdminOrOwner=false)', () => {
    const visible = buildVisibleGroups(false);
    const workspaceGroup = visible.find((g) => g.id === 'workspace');
    const ids = workspaceGroup ? workspaceGroup.items.map((item) => item.id) : [];
    expect(ids).not.toContain('assignment');
  });

  test('buildVisibleGroups shows assignment for admin/owner roles (isAdminOrOwner=true)', () => {
    const visible = buildVisibleGroups(true);
    const workspaceGroup = visible.find((g) => g.id === 'workspace');
    const ids = workspaceGroup.items.map((item) => item.id);
    expect(ids).toContain('assignment');
  });
});
