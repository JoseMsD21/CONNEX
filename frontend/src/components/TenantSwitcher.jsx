import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Building2, RefreshCw, AlertCircle } from 'lucide-react';
import authService from '../services/authService';

const SWITCH_ERROR_DISPLAY_MS = 4000;

// Builds avatar initials from a display name or UUID prefix.
const buildInitials = (name) => name.slice(0, 2).toUpperCase();

// Renders one tenant row in the dropdown list.
function TenantRow({ tenant, isActive, onSwitch }) {
  const initials = buildInitials(tenant.tenantName || tenant.tenantId);
  if (isActive) {
    return (
      <button disabled className="w-full flex items-center gap-3 px-4 py-3 text-left bg-blue-600/20 cursor-default">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
          {initials}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium truncate text-blue-300">{tenant.tenantName || tenant.tenantId}</p>
          <p className="text-xs text-gray-500 capitalize">{tenant.role}</p>
        </div>
        <span className="ml-auto text-xs bg-blue-600 text-white px-2 py-0.5 rounded-full shrink-0">Activo</span>
      </button>
    );
  }
  return (
    <button
      onClick={() => onSwitch(tenant.tenantId)}
      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-700 transition"
    >
      <div className="w-8 h-8 rounded-lg bg-gray-600 flex items-center justify-center text-gray-300 text-xs font-bold shrink-0">
        {initials}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium truncate text-gray-200">{tenant.tenantName || tenant.tenantId}</p>
        <p className="text-xs text-gray-500 capitalize">{tenant.role}</p>
      </div>
    </button>
  );
}

export default function TenantSwitcher() {
  const [isOpen, setIsOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState(null);
  const [tenants, setTenants] = useState([]);
  const menuRef = useRef(null);
  const user = authService.getUser();

  // Load all active memberships for the current user on mount.
  useEffect(() => {
    let cancelled = false;
    const loadTenants = async () => {
      try {
        const result = await authService.getTenants();
        if (!cancelled) setTenants(result);
      } catch (_err) {
        // Silently ignore — component simply won't appear if fetch fails
      }
    };
    loadTenants();
    return () => { cancelled = true; };
  }, []);

  // Close dropdown on outside click.
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-clear switch errors after a timeout.
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), SWITCH_ERROR_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [error]);

  // Don't render until user context and at least 2 memberships are available.
  if (!user?.tenantId || tenants.length < 2) return null;

  const displayName = user.tenantName || user.tenantId;

  const handleSwitch = async (targetTenantId) => {
    if (targetTenantId === user.tenantId || switching) return;
    setIsOpen(false);
    setSwitching(true);
    setError(null);
    try {
      await authService.switchTenant(targetTenantId);
      window.location.reload();
    } catch (err) {
      setError(err?.response?.data?.message || 'No se pudo cambiar de tenant. Intenta de nuevo.');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      {error && (
        <div className="absolute right-0 top-full mt-2 w-72 z-50">
          <div className="flex items-start gap-2 p-3 bg-red-900/80 border border-red-700 rounded-lg text-red-300 text-xs shadow-xl">
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)} className="shrink-0 hover:text-red-100 transition">&times;</button>
          </div>
        </div>
      )}

      <button
        onClick={() => setIsOpen((prev) => !prev)}
        disabled={switching}
        className="flex items-center gap-2 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition"
        aria-label="Tenant activo"
        aria-expanded={isOpen}
      >
        {switching
          ? <RefreshCw size={14} className="text-gray-400 animate-spin" />
          : <Building2 size={14} className="text-gray-400" />}
        <span className="text-gray-200 text-xs font-medium truncate max-w-[100px]">{displayName}</span>
        <span className="text-gray-500 text-xs capitalize">{user.tenantRole || 'agent'}</span>
        <ChevronDown size={12} className="text-gray-500" />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-64 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-gray-700">
            <p className="text-xs text-gray-400 font-semibold uppercase tracking-wide">Cambiar tenant</p>
          </div>
          {tenants.map((tenant) => (
            <TenantRow
              key={tenant.tenantId}
              tenant={tenant}
              isActive={tenant.tenantId === user.tenantId}
              onSwitch={handleSwitch}
            />
          ))}
        </div>
      )}
    </div>
  );
}
