import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { ApiError } from '@/api/api-error';
import { api } from '@/api/client';
import type { OperationKey } from '@/api/permissions';
import { BOARD_SCHEMAS } from './dashboards-schemas';

export const BOARDS = ['monthly', 'general', 'finance', 'projects', 'crm', 'hr', 'me'] as const;
export type Board = (typeof BOARDS)[number];
/** Onglets de la page « Tableaux de bord » ; le mensuel est la page d'accueil. */
export const TAB_BOARDS = ['general', 'finance', 'projects', 'crm', 'hr', 'me'] as const;
export type TabBoard = (typeof TAB_BOARDS)[number];

/** Opération du contrat qui ouvre chaque tableau : la seule source des droits (R17). */
export const BOARD_OPERATION = {
  monthly: 'GET /dashboards/monthly',
  general: 'GET /dashboards/general',
  finance: 'GET /dashboards/finance',
  projects: 'GET /dashboards/projects',
  crm: 'GET /dashboards/crm',
  hr: 'GET /dashboards/hr',
  me: 'GET /dashboards/me',
} as const satisfies Record<Board, OperationKey>;

/** Tableaux qui tracent des séries sur plusieurs mois (choix de la fenêtre). */
export const WINDOWED_BOARDS: ReadonlySet<Board> = new Set([
  'monthly',
  'finance',
  'projects',
  'crm',
  'hr',
]);
/** Tableaux sans notion de période (« Mon espace » lit le jour même). */
export const UNDATED_BOARDS: ReadonlySet<Board> = new Set(['me']);

export interface BoardPeriod {
  month?: string;
  months?: number;
}

export type BoardData<B extends Board> = z.infer<(typeof BOARD_SCHEMAS)[B]>;

/*
 * Le mensuel et la finance contiennent des salaires pour l'admin : cache court, jamais persistant
 * (R13). Le serveur garde lui-même ses calculs une minute.
 */
const CACHE: Record<Board, { staleTime: number; gcTime?: number }> = {
  monthly: { staleTime: 30_000, gcTime: 60_000 },
  finance: { staleTime: 30_000, gcTime: 60_000 },
  general: { staleTime: 60_000 },
  projects: { staleTime: 60_000 },
  crm: { staleTime: 60_000 },
  hr: { staleTime: 60_000 },
  me: { staleTime: 30_000 },
};

export const dashboardKeys = {
  all: ['dashboards'] as const,
  board: (board: Board, period: BoardPeriod) =>
    [...dashboardKeys.all, board, period.month ?? null, period.months ?? null] as const,
};

async function fetchBoard<B extends Board>(
  board: B,
  period: BoardPeriod,
  refresh: boolean,
): Promise<BoardData<B>> {
  const query = UNDATED_BOARDS.has(board)
    ? { refresh: refresh || undefined }
    : {
        month: period.month,
        months: WINDOWED_BOARDS.has(board) ? period.months : undefined,
        refresh: refresh || undefined,
      };
  // Les sept chemins partagent les mêmes paramètres ; seul le corps diffère.
  const { data, error, response } = await api.GET(`/dashboards/${board}` as '/dashboards/monthly', {
    params: { query },
  });
  if (error !== undefined || !data) throw ApiError.fromResponse(response, error);
  return BOARD_SCHEMAS[board].parse(data.data) as BoardData<B>;
}

export function useDashboard<B extends Board>(board: B, period: BoardPeriod, enabled = true) {
  return useQuery({
    queryKey: dashboardKeys.board(board, period),
    queryFn: () => fetchBoard(board, period, false),
    placeholderData: keepPreviousData,
    enabled,
    ...CACHE[board],
  });
}

/** Actualisation à la demande : le serveur recalcule sans son cache, la réponse remplace l'ancienne. */
export function useRefreshDashboard<B extends Board>(board: B, period: BoardPeriod) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => fetchBoard(board, period, true),
    onSuccess: (data) => {
      queryClient.setQueryData<BoardData<B>>(dashboardKeys.board(board, period), data);
    },
  });
}
