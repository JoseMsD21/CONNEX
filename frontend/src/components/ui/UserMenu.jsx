import React, { useState, useRef, useEffect } from 'react';
import { User, ChevronDown, LogOut, Settings } from 'lucide-react';
import authService from '../../services/authService';

export default function UserMenu({ onLogout, onSettings }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const user = authService.getUser();

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    setIsOpen(false);
    onLogout?.();
  };

  const handleSettings = () => {
    setIsOpen(false);
    onSettings?.();
  };

  const displayName = user.name || user.email || 'Usuario';
  const displayEmail = user.email || '';
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2 p-1.5 hover:bg-slate-700 rounded-lg transition"
        aria-label="Menú de usuario"
      >
        <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold">
          {initials}
        </div>
        <ChevronDown size={14} className="text-slate-400" />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-56 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-700">
            <p className="text-white font-semibold text-sm truncate">{displayName}</p>
            {displayEmail && (
              <p className="text-slate-400 text-xs truncate mt-0.5">{displayEmail}</p>
            )}
          </div>

          <div className="py-1">
            <button
              onClick={handleSettings}
              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700 hover:text-white transition text-left"
            >
              <Settings size={16} />
              Configuración
            </button>
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-400 hover:bg-slate-700 hover:text-red-300 transition text-left"
            >
              <LogOut size={16} />
              Cerrar Sesión
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
