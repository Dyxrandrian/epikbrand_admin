import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PaginationMeta } from '@/api/unwrap';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatNumber } from '@/lib/format';
import { PER_PAGE_OPTIONS } from './list-search';

interface DataTablePaginationProps {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
  /** Absent : pas de choix du nombre de lignes (liste courte, ex. historique d'une fiche). */
  onPerPageChange?: (perPage: number) => void;
}

/** Pagination d'après le `meta` du serveur : jamais recalculée à partir des lignes reçues (R3). */
export function DataTablePagination({
  meta,
  onPageChange,
  onPerPageChange,
}: DataTablePaginationProps) {
  const { t } = useTranslation();
  const page = meta.page ?? 1;
  const perPage = meta.per_page ?? PER_PAGE_OPTIONS[0];
  const total = meta.total ?? 0;
  const totalPages = Math.max(meta.total_pages ?? 1, 1);
  const from = total === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);

  return (
    <nav
      aria-label={t('dataTable.pagination')}
      className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"
    >
      <p aria-live="polite">
        {t('dataTable.range', {
          from: formatNumber(from),
          to: formatNumber(to),
          total: formatNumber(total),
        })}
      </p>
      <div className="flex items-center gap-2">
        {onPerPageChange ? (
          <>
            <span className="hidden sm:inline">{t('dataTable.perPage')}</span>
            <Select
              value={String(perPage)}
              onValueChange={(value) => onPerPageChange(Number(value))}
            >
              <SelectTrigger size="sm" className="w-18" aria-label={t('dataTable.perPage')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PER_PAGE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        ) : null}
        <span className="px-1 tabular-nums">
          {t('dataTable.pageOf', { page: formatNumber(page), total: formatNumber(totalPages) })}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('dataTable.previous')}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('dataTable.next')}
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}
