import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { cn } from '@/lib/utils';

export interface PickerOption {
  id: string;
  label: string;
  description?: string | null;
}

export interface EntityPickerProps {
  value: string | null;
  onChange: (id: string | null, option: PickerOption | null) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Permet de vider le choix. */
  clearable?: boolean;
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  className?: string;
}

interface EntityPickerConfig {
  /** Préfixe des clés de cache, ex. `users`. */
  entity: string;
  /** Recherche côté serveur (les listes peuvent dépasser une page). */
  search: (query: string) => Promise<PickerOption[]>;
  /** Retrouve le libellé d'un identifiant déjà choisi (formulaire de modification). */
  resolve: (id: string) => Promise<PickerOption>;
  searchPlaceholder: string;
  emptyText: string;
}

/**
 * Sélecteur à recherche : la liste est demandée au serveur (recherche temporisée, R36),
 * jamais filtrée localement sur une page partielle.
 */
export function EntityPicker({
  value,
  onChange,
  placeholder,
  disabled,
  clearable = true,
  className,
  entity,
  search,
  resolve,
  searchPlaceholder,
  emptyText,
  ...aria
}: EntityPickerProps & EntityPickerConfig) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<PickerOption | null>(null);
  const debounced = useDebouncedValue(query.trim());

  const options = useQuery({
    queryKey: ['picker', entity, 'search', debounced],
    queryFn: () => search(debounced),
    enabled: open,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const known = chosen?.id === value ? chosen : null;
  const current = useQuery({
    queryKey: ['picker', entity, 'one', value],
    queryFn: () => resolve(value ?? ''),
    enabled: value !== null && known === null,
    staleTime: 5 * 60_000,
  });
  const selected = known ?? (value !== null ? (current.data ?? null) : null);

  const select = (option: PickerOption) => {
    setChosen(option);
    onChange(option.id, option);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            {...aria}
            type="button"
            variant="outline"
            aria-haspopup="listbox"
            aria-expanded={open}
            disabled={disabled}
            className="w-full min-w-0 justify-between font-normal"
          >
            <span className={cn('truncate', !selected && 'text-muted-foreground')}>
              {selected?.label ??
                (value !== null && current.isPending
                  ? t('states.loading')
                  : (placeholder ?? t('pickers.choose')))}
            </span>
            <ChevronsUpDown className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput value={query} onValueChange={setQuery} placeholder={searchPlaceholder} />
            <CommandList>
              {options.isPending ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  {t('states.loading')}
                </p>
              ) : options.isError ? (
                <p role="alert" className="px-3 py-6 text-center text-sm text-destructive">
                  {errorMessage(options.error, t)}
                </p>
              ) : (
                <>
                  <CommandEmpty>{emptyText}</CommandEmpty>
                  <CommandGroup>
                    {options.data.map((option) => (
                      <CommandItem
                        key={option.id}
                        value={option.id}
                        onSelect={() => select(option)}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate">{option.label}</p>
                          {option.description ? (
                            <p className="truncate text-xs text-muted-foreground">
                              {option.description}
                            </p>
                          ) : null}
                        </div>
                        <Check
                          className={cn(
                            'ml-auto',
                            option.id === value ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {clearable && value !== null && !disabled ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t('pickers.clear')}
          onClick={() => {
            setChosen(null);
            onChange(null, null);
          }}
        >
          <X />
        </Button>
      ) : null}
    </div>
  );
}
