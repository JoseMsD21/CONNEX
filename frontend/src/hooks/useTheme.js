import { useContext } from 'react';
import { ThemeContext } from '../context/ThemeContext';

// Standard context-consumer hook. Throws a descriptive error when used
// outside <ThemeProvider> instead of silently returning undefined, so
// missing-provider bugs surface immediately during development.
export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

export default useTheme;
