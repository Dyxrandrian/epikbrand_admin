import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '@/api/client';
import { unwrap } from '@/api/unwrap';

/**
 * Le contrat décrit cette réponse comme un objet libre : sa forme vient du code du backend
 * (NavigationCountersService). Chaque bloc est facultatif : les blocs « à valider » et
 * « factures en retard » n'existent que pour admin et manager (R18).
 */
const countersSchema = z.object({
  notifications: z.object({ unread: z.number() }).partial().optional(),
  my_tasks: z
    .object({ open: z.number(), overdue: z.number(), due_today: z.number() })
    .partial()
    .optional(),
  to_validate: z
    .object({
      leave_requests: z.number(),
      training_requests: z.number(),
      expenses: z.number(),
      total: z.number(),
    })
    .partial()
    .optional(),
  overdue_invoices: z.number().optional(),
});

export type NavigationCounters = z.infer<typeof countersSchema>;

export const shellKeys = {
  all: ['shell'] as const,
  counters: () => [...shellKeys.all, 'counters'] as const,
};

async function fetchCounters(): Promise<NavigationCounters> {
  const data = unwrap(await api.GET('/navigation/counters'));
  const parsed = countersSchema.safeParse(data);
  if (!parsed.success) {
    // R9 : écart entre la réponse réelle et la forme attendue, signalé plutôt que deviné.
    console.warn('Compteurs du menu : forme inattendue', parsed.error.issues);
    return {};
  }
  return parsed.data;
}

/**
 * Pastilles du menu : relues chaque minute tant que l'onglet est visible. Le flux temps réel
 * (module Notifications) met à jour le nombre de non-lues sans attendre et relit le reste.
 */
export function useNavigationCounters() {
  return useQuery({
    queryKey: shellKeys.counters(),
    queryFn: fetchCounters,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}
