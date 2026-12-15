import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type InputProps = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type' | 'min' | 'max'>;

interface DateFieldProps extends InputProps {
  /** Date `AAAA-MM-JJ` telle que l'API l'attend, ou chaîne vide (R27 : aucun fuseau en jeu). */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
}

/**
 * Sélecteur de date natif : accessible au clavier et sur téléphone, et il produit directement
 * une date `AAAA-MM-JJ`, sans conversion par le fuseau du navigateur.
 */
export function DateField({ value, onChange, className, ...props }: DateFieldProps) {
  return (
    <Input
      {...props}
      type="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn('w-44 tabular-nums', className)}
    />
  );
}
