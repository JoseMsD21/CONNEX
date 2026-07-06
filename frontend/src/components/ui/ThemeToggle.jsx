import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

const TOGGLE_ICON_SIZE = 18;

// Compact 36x36 button that flips between light and dark theme.
// Shows the icon for the theme the click will switch TO (Moon while light,
// Sun while dark), matching the common "switch to X" affordance pattern.
export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  const label = isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`w-9 h-9 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0 ${className}`}
    >
      {isDark ? <Sun size={TOGGLE_ICON_SIZE} /> : <Moon size={TOGGLE_ICON_SIZE} />}
    </button>
  );
}
