import { useRef, type ReactNode } from 'react';
import {
  flexRender,
  useTable,
  type ColumnVisibilityState,
  type OnChangeFn,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PaginationMeta } from '@/api/unwrap';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { useLocalStorageState } from '@/lib/use-local-storage-state';
import { cn } from '@/lib/utils';
import { ColumnsMenu } from './columns-menu';
import { DataTablePagination } from './data-table-pagination';
import { sortToSorting, sortingToSort } from './list-search';
import { dataTableFeatures, type DataColumn } from './table-features';

/** Au-delà, seules les lignes visibles sont rendues (R36). */
const VIRTUALIZE_FROM = 50;
const ROW_HEIGHT = 41;

function isVisibilityState(value: unknown): value is ColumnVisibilityState {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every((entry) => typeof entry === 'boolean')
  );
}

export interface DataTableProps<T extends RowData> {
  /** Identifiant stable : sert à mémoriser les colonnes affichées. */
  tableId: string;
  /** Colonnes sans `accessor` : le tri est fait par le serveur, l'`id` d'une colonne triable est le champ `sort` de l'API. */
  columns: DataColumn<T>[];
  data: T[] | undefined;
  getRowId: (row: T) => string;
  meta: PaginationMeta | undefined;
  /** États R29 : chargement (squelette), erreur (réessayer), vide, succès. */
  status: 'pending' | 'error' | 'success';
  error?: unknown;
  onRetry?: () => void;
  /** Lecture en cours pendant qu'une page précédente reste affichée. */
  isFetching?: boolean;
  empty: ReactNode;
  sort: string | undefined;
  onSortChange: (sort: string | undefined) => void;
  onPageChange: (page: number) => void;
  /** Absent : nombre de lignes fixe (liste dans une fiche). */
  onPerPageChange?: (perPage: number) => void;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
  /** Barre au-dessus du tableau (filtres) ; le menu des colonnes s'y ajoute à droite. */
  toolbar?: ReactNode;
}

export function DataTable<T extends RowData>({
  tableId,
  columns,
  data,
  getRowId,
  meta,
  status,
  error,
  onRetry,
  isFetching = false,
  empty,
  sort,
  onSortChange,
  onPageChange,
  onPerPageChange,
  rowSelection,
  onRowSelectionChange,
  toolbar,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [columnVisibility, setColumnVisibility] = useLocalStorageState<ColumnVisibilityState>(
    `tupleo-columns:${tableId}`,
    {},
    isVisibilityState,
  );

  const sorting = sortToSorting(sort);
  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater;
    onSortChange(sortingToSort(next));
  };

  const table = useTable({
    features: dataTableFeatures,
    data: data ?? [],
    columns,
    getRowId,
    manualSorting: true,
    enableMultiSort: false,
    enableSortingRemoval: true,
    defaultColumn: { enableSorting: false },
    state: { sorting, columnVisibility, rowSelection: rowSelection ?? {} },
    onSortingChange,
    onColumnVisibilityChange: setColumnVisibility,
    enableRowSelection: Boolean(onRowSelectionChange),
    onRowSelectionChange,
  });

  const rows = table.getRowModel().rows;
  const virtualize = rows.length > VIRTUALIZE_FROM;
  // TanStack Virtual n'est pas mémoïsable par React Compiler : il saute ce composant, ce qui est voulu ici.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
    enabled: virtualize,
  });
  const virtualRows = virtualize ? virtualizer.getVirtualItems() : null;
  const paddingTop = virtualRows?.[0]?.start ?? 0;
  const paddingBottom = virtualRows?.length
    ? virtualizer.getTotalSize() - (virtualRows[virtualRows.length - 1]?.end ?? 0)
    : 0;
  const visibleRows = virtualRows ? virtualRows.flatMap((item) => rows[item.index] ?? []) : rows;
  const columnCount = table.getVisibleLeafColumns().length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{toolbar}</div>
        <ColumnsMenu table={table} />
      </div>

      {status === 'pending' ? <LoadingState rows={8} /> : null}
      {status === 'error' ? <ErrorState error={error} onRetry={onRetry} /> : null}
      {status === 'success' && rows.length === 0 ? empty : null}

      {status === 'success' && rows.length > 0 ? (
        <div
          ref={scrollRef}
          className={cn(
            'relative max-h-[calc(100dvh-15rem)] overflow-auto rounded-lg border border-border bg-card',
            isFetching && 'opacity-70 transition-opacity',
          )}
          aria-busy={isFetching}
        >
          <table className="w-full caption-bottom border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="border-b border-border">
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    const label = header.column.columnDef.meta?.label;
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === 'asc'
                            ? 'ascending'
                            : sorted === 'desc'
                              ? 'descending'
                              : undefined
                        }
                        className={cn(
                          'h-9 px-3 text-left align-middle text-xs font-medium whitespace-nowrap text-muted-foreground',
                          header.column.columnDef.meta?.className,
                        )}
                      >
                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="-mx-1 inline-flex items-center gap-1 rounded px-1 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={label ? t('dataTable.sortBy', { label }) : undefined}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sorted === 'asc' ? (
                              <ArrowUp className="size-3.5" aria-hidden />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="size-3.5" aria-hidden />
                            ) : (
                              <ChevronsUpDown className="size-3.5 opacity-50" aria-hidden />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {paddingTop > 0 ? (
                <tr aria-hidden>
                  {/* Cellule d'espacement de la virtualisation, sans contenu. */}
                  {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label */}
                  <td colSpan={columnCount} style={{ height: paddingTop }} />
                </tr>
              ) : null}
              {visibleRows.map((row) => (
                <tr
                  key={row.id}
                  data-state={row.getIsSelected() ? 'selected' : undefined}
                  className="h-10 border-b border-border last:border-b-0 hover:bg-muted/50 data-[state=selected]:bg-accent"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn(
                        'px-3 py-2 align-middle',
                        cell.column.columnDef.meta?.className,
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
              {paddingBottom > 0 ? (
                <tr aria-hidden>
                  {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label */}
                  <td colSpan={columnCount} style={{ height: paddingBottom }} />
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {status === 'success' && meta ? (
        <DataTablePagination
          meta={meta}
          onPageChange={onPageChange}
          onPerPageChange={onPerPageChange}
        />
      ) : null}
    </div>
  );
}
