import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light' | 'orange';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window === 'undefined') return 'dark';
    const stored = window.localStorage.getItem('flick_theme');
    return stored === 'light' || stored === 'dark' || stored === 'orange' ? stored : 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-orange');
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'orange') {
      root.classList.add('theme-orange');
    }
    window.localStorage.setItem('flick_theme', theme);
  }, [theme]);

  const toggleTheme = () =>
    setThemeState((prev) =>
      prev === 'dark' ? 'orange' : prev === 'orange' ? 'light' : 'dark'
    );
  const setTheme = (next: Theme) => setThemeState(next);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
