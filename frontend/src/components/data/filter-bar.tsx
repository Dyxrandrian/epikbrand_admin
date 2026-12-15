import { useEffect, useId, useState } from 'react';
import { FilterX, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { cn } from '@/lib/utils';

/** Recherche temporisée (R36) ; la valeur officielle reste celle de l'URL. */
export function SearchFilter({
  value,
  onChange,
  placeholder,
}: {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value ?? '');
  const [synced, setSynced] = useState(value);
  const debounced = useDebouncedValue(text);

  // L'URL a changé sans nous (retour arrière, réinitialisation) : on reprend sa valeur.
  if (value !== synced) {
    setSynced(value);
    setText(value ?? '');
  }

  useEffect(() => {
    const next = debounced.trim() || undefined;
    if (next !== value) onChange(next);
    // Seule la frappe temporisée déclenche la recherche.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  return (
    <div className="relative w-full sm:w-64">
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder ?? t('filters.search')}
        aria-label={placeholder ?? t('filters.search')}
        className="h-8 pl-8"
      />
    </div>
  );
}

const ALL = '__all__';

export interface FilterOption<V extends string> {
  value: V;
  label: string;
}

/** Filtre à choix unique dans une liste ; « Tous » retire le filtre. */
export function SelectFilter<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V | undefined;
  options: readonly FilterOption<V>[];
  onChange: (value: V | undefined) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(next) => onChange(options.find((option) => option.value === next)?.value)}
    >
      <SelectTrigger size="sm" aria-label={label} className="min-w-36">
        <span className="text-muted-foreground">{label} :</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t('filters.all')}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Choix exclusif en boutons (« Actifs / Archivés / Tous »), navigable au clavier. */
export function SegmentedFilter<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: readonly FilterOption<V>[];
  onChange: (value: V) => void;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex h-8 items-center rounded-lg border border-border bg-muted p-0.5"
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring',
              checked && 'bg-background text-foreground shadow-sm',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

export type ArchivedValue = 'exclude' | 'only' | 'include';

/** Filtre des éléments archivés, aux valeurs de l'API (`archived`). Sans valeur : actifs seulement. */
export function ArchivedFilter({
  value,
  onChange,
}: {
  value: ArchivedValue | undefined;
  onChange: (value: ArchivedValue | undefined) => void;
}) {
  const { t } = useTranslation();
  const options: FilterOption<ArchivedValue>[] = [
    { value: 'exclude', label: t('filters.archived.exclude') },
    { value: 'only', label: t('filters.archived.only') },
    { value: 'include', label: t('filters.archived.include') },
  ];
  return (
    <SegmentedFilter
      label={t('filters.archived.label')}
      value={value ?? 'exclude'}
      options={options}
      onChange={(next) => onChange(next === 'exclude' ? undefined : next)}
    />
  );
}

/** Bouton « Réinitialiser », affiché seulement si un filtre est actif. */
export function ResetFilters({ active, onReset }: { active: boolean; onReset: () => void }) {
  const { t } = useTranslation();
  if (!active) return null;
  return (
    <Button variant="ghost" size="sm" onClick={onReset}>
      <FilterX />
      {t('filters.reset')}
    </Button>
  );
}
