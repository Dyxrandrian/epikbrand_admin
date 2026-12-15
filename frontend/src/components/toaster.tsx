import { Toaster as Sonner } from 'sonner';
import { useTheme } from '@/theme/use-theme';

/** Messages éphémères (Sonner), au thème de l'application. Utilisation : `toast.success('…')`. */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme}
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: 'border-border bg-popover text-popover-foreground',
          description: 'text-muted-foreground',
        },
      }}
    />
  );
}
