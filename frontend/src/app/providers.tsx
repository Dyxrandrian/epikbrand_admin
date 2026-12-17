import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/api/query-client';
import { AppErrorBoundary } from '@/components/app-error-boundary';
import { ConnectionBanner } from '@/components/connection-banner';
import { Toaster } from '@/components/toaster';
import { ThemeProvider } from '@/theme/theme-provider';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AppErrorBoundary>{children}</AppErrorBoundary>
        <ConnectionBanner />
        <Toaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
