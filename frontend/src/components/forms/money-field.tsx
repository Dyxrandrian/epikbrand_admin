import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { getCompanyLocale } from '@/lib/company-locale';
import { currencyDecimals } from '@/lib/format';
import { fromCents, toCents } from '@/lib/money';
import { cn } from '@/lib/utils';

type InputProps = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'>;

interface MoneyFieldProps extends InputProps {
  /** Montant décimal tel que l'API l'attend (« 1250000.50 »), ou chaîne vide. */
  value: string;
  onChange: (value: string) => void;
  /** Devise affichée ; celle de l'entreprise par défaut (R26). */
  currency?: string;
  /** Décimales autorisées : 0 pour l'Ariary. */
  decimals?: number;
}

/**
 * Saisie d'un montant : virgule ou point acceptés, espaces ignorés.
 * Au départ du champ, la valeur est normalisée (« 1 250,5 » → « 1250.50 ») ; aucun total n'est calculé ici (R26).
 */
export function MoneyField({
  value,
  onChange,
  currency = getCompanyLocale().currency,
  decimals,
  className,
  onBlur,
  ...props
}: MoneyFieldProps) {
  const digits = decimals ?? currencyDecimals(currency);

  const normalize = () => {
    if (!value.trim()) return;
    const cents = toCents(value);
    if (cents === null) return; // saisie illisible : laissée telle quelle, la validation la signalera
    const normalized = fromCents(cents).toFixed(digits);
    if (normalized !== value) onChange(normalized);
  };

  return (
    <div className="relative">
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => {
          normalize();
          onBlur?.(event);
        }}
        className={cn('pr-14 text-right tabular-nums', className)}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground"
      >
        {currency}
      </span>
    </div>
  );
}

/** Pour un schéma Zod : la saisie est-elle un montant lisible ? */
export function isValidAmount(value: string): boolean {
  return value.trim() === '' || toCents(value) !== null;
}
