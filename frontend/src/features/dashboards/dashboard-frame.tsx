import { useMemo, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/api/error-message';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatDateTime, formatTime, toCompanyIsoDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { monthTitle } from './charts/chart-utils';
import {
  UNDATED_BOARDS,
  useDashboard,
  useRefreshDashboard,
  WINDOWED_BOARDS,
  type Board,
  type BoardData,
} from './dashboards-api';
import { WINDOW_CHOICES, type DashboardSearch } from './dashboards-search';

const DEFAULT_WINDOW = 12;

function shiftMonth(month: string, delta: number): string {
  const [year = 1970, value = 1] = month.split('-').map(Number);
  const index = year * 12 + (value - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/**
 * Cadre commun d'un tableau : une seule rangée de filtres au-dessus de tout ce qu'elle concerne
 * (mois, fenêtre), date du calcul et actualisation à la demande. Au rechargement, le rendu précédent
 * reste affiché, atténué : pas de squelette ni de saut de mise en page.
 */
export function DashboardFrame<B extends Board>({
  board,
  search,
  onSearch,
  children,
}: {
  board: B;
  search: DashboardSearch;
  onSearch: (patch: DashboardSearch) => void;
  children: (data: BoardData<B>) => ReactNode;
}) {
  const { t } = useTranslation();
  const period = useMemo(
    () => ({ month: search.month, months: search.months }),
    [search.month, search.months],
  );
  const query = useDashboard(board, period);
  const refresh = useRefreshDashboard(board, period);
  const currentMonth = toCompanyIsoDate().slice(0, 7);
  const month = search.month ?? currentMonth;
  const dated = !UNDATED_BOARDS.has(board);
  const windowed = WINDOWED_BOARDS.has(board);

  const doRefresh = () =>
    refresh.mutate(undefined, {
      onSuccess: () => toast.success(t('dashboards.refreshed')),
      onError: (error) => toast.error(errorMessage(error, t)),
    });

  const data = query.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {dated ? (
          <fieldset className="flex items-center gap-1 rounded-lg border border-border bg-card p-0.5">
            <legend className="sr-only">{t('dashboards.period.label')}</legend>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t('dashboards.period.previous')}
              onClick={() => onSearch({ ...search, month: shiftMonth(month, -1) })}
            >
              <ChevronLeft />
            </Button>
            <span
              className="min-w-32 text-center text-sm font-medium capitalize"
              aria-live="polite"
            >
              {monthTitle(month)}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t('dashboards.period.next')}
              disabled={month >= currentMonth}
              onClick={() => {
                const next = shiftMonth(month, 1);
                onSearch({ ...search, month: next >= currentMonth ? undefined : next });
              }}
            >
              <ChevronRight />
            </Button>
          </fieldset>
        ) : null}
        {dated && month !== currentMonth ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onSearch({ ...search, month: undefined })}
          >
            {t('dashboards.period.current')}
          </Button>
        ) : null}
        {windowed ? (
          <Select
            value={String(search.months ?? DEFAULT_WINDOW)}
            onValueChange={(value) =>
              onSearch({
                ...search,
                months: Number(value) === DEFAULT_WINDOW ? undefined : Number(value),
              })
            }
          >
            <SelectTrigger className="h-9 w-44" aria-label={t('dashboards.period.window')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WINDOW_CHOICES.map((choice) => (
                <SelectItem key={choice} value={String(choice)}>
                  {t('dashboards.period.months', { count: choice })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {data ? (
            <p
              className="text-xs text-muted-foreground"
              title={formatDateTime(data.generated_at, { timeStyle: 'medium' })}
            >
              {data.cached
                ? t('dashboards.computedCached', {
                    time: formatTime(data.generated_at),
                    seconds: data.cache_ttl_seconds,
                  })
                : t('dashboards.computedAt', { time: formatTime(data.generated_at) })}
            </p>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={doRefresh}
            disabled={refresh.isPending || query.isPending}
          >
            <RefreshCw className={cn(refresh.isPending && 'animate-spin')} />
            {t('dashboards.refresh')}
          </Button>
        </div>
      </div>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError && !data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : data ? (
        <div
          aria-busy={query.isFetching || refresh.isPending}
          className={cn(
            'transition-opacity',
            (query.isPlaceholderData || refresh.isPending) && 'opacity-60',
          )}
        >
          {children(data)}
        </div>
      ) : null}
    </div>
  );
}
