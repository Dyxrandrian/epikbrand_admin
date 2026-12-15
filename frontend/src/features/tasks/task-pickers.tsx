import { useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, Plus, Tag, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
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
import { LabelChip, PersonAvatar } from './task-badges';
import { searchPeople, useLabels, type TaskPerson } from './tasks-api';

/**
 * Choix de plusieurs personnes, recherche côté serveur (R36). `value` garde les personnes entières
 * pour afficher les noms sans relire chaque fiche.
 */
export function PeoplePicker({
  value,
  onChange,
  trigger,
  disabled,
}: {
  value: TaskPerson[];
  onChange: (people: TaskPerson[]) => void;
  /** Bouton d'ouverture ; par défaut « Ajouter ». */
  trigger?: ReactNode;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 250);
  const results = useQuery({
    queryKey: ['picker', 'users', 'people', debounced],
    queryFn: () => searchPeople(debounced),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  const selected = new Set(value.map((person) => person.id));

  const toggle = (person: TaskPerson) =>
    onChange(
      selected.has(person.id) ? value.filter((item) => item.id !== person.id) : [...value, person],
    );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? (
          <Button type="button" variant="outline" size="sm">
            <UserPlus />
            {t('tasks.pickers.addPeople')}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={t('pickers.user.search')}
          />
          <CommandList>
            <CommandEmpty>
              {results.isFetching ? t('states.loading') : t('pickers.user.empty')}
            </CommandEmpty>
            <CommandGroup>
              {(results.data ?? []).map((person) => (
                <CommandItem key={person.id} value={person.id} onSelect={() => toggle(person)}>
                  <PersonAvatar person={person} />
                  <span className="flex-1 truncate">{person.name}</span>
                  <Check
                    className={cn('size-4', selected.has(person.id) ? 'opacity-100' : 'opacity-0')}
                    aria-hidden
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Choix de plusieurs étiquettes parmi celles de l'entreprise. */
export function LabelsPicker({
  value,
  onChange,
  trigger,
  disabled,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  trigger?: ReactNode;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const labels = useLabels();
  const selected = new Set(value);

  const toggle = (id: string) =>
    onChange(selected.has(id) ? value.filter((item) => item !== id) : [...value, id]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? (
          <Button type="button" variant="outline" size="sm">
            <Tag />
            {t('tasks.pickers.labels')}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder={t('tasks.pickers.searchLabels')} />
          <CommandList>
            <CommandEmpty>
              {labels.isPending ? t('states.loading') : t('tasks.pickers.noLabels')}
            </CommandEmpty>
            <CommandGroup>
              {(labels.data ?? []).map((label) =>
                label.id ? (
                  <CommandItem
                    key={label.id}
                    value={label.name ?? label.id}
                    onSelect={() => toggle(label.id ?? '')}
                  >
                    <LabelChip
                      label={{ id: label.id, name: label.name ?? '', color: label.color ?? '' }}
                      className="border-transparent px-0"
                    />
                    <Check
                      className={cn(
                        'ml-auto size-4',
                        selected.has(label.id) ? 'opacity-100' : 'opacity-0',
                      )}
                      aria-hidden
                    />
                  </CommandItem>
                ) : null,
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Liste des personnes choisies, chacune retirable. */
export function PeopleList({
  people,
  onRemove,
  removeLabel,
}: {
  people: TaskPerson[];
  onRemove?: (person: TaskPerson) => void;
  removeLabel: (person: TaskPerson) => string;
}) {
  if (people.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {people.map((person) => (
        <li
          key={person.id}
          className="flex items-center gap-1.5 rounded-full border border-border py-0.5 pr-1 pl-0.5 text-sm"
        >
          <PersonAvatar person={person} />
          <span className="max-w-40 truncate">{person.name}</span>
          {onRemove ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={removeLabel(person)}
              onClick={() => onRemove(person)}
            >
              <Plus className="rotate-45" />
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
