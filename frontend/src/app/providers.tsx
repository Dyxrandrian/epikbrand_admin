import type { ReactNode } from 'react';
import { AppErrorBoundary } from '@/components/app-error-boundary';
import { ThemeProvider } from '@/theme/theme-provider';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AppErrorBoundary>{children}</AppErrorBoundary>
    </ThemeProvider>
  );
}