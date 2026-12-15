import { useCallback, useState } from 'react';

/**
 * Préférence d'interface mémorisée dans le navigateur (colonnes visibles…).
 * Jamais de donnée serveur ni de donnée sensible ici (R10, R13, R19).
 */
export function useLocalStorageState<T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => value is T,
) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return initial;
      const parsed: unknown = JSON.parse(raw);
      return isValid(parsed) ? parsed : initial;
    } catch {
      return initial;
    }
  });

  const update = useCallback(
    (next: T | ((previous: T) => T)) => {
      setValue((previous) => {
        const resolved = typeof next === 'function' ? (next as (previous: T) => T)(previous) : next;
        try {
          localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          /* stockage indisponible : la préférence ne survivra pas au rechargement */
        }
        return resolved;
      });
    },
    [key],
  );

  return [value, update] as const;
}
