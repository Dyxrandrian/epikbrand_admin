import { createContext } from 'react';

export type Theme = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
}

export const STORAGE_KEY = 'tupleo-theme';
export const ThemeContext = createContext<ThemeContextValue | null>(null);
