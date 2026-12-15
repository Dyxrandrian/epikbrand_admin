import type { ReactNode } from 'react';
import type { RowData, RowSelectionState } from '@tanstack/react-table';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { DataColumn } from './table-features';

/**
 * Colonne de sélection multiple. Les libellés sont fournis par la page (le nom de la ligne
 * rend la case compréhensible par un lecteur d'écran).
 */
export function selectionColumn<T extends RowData>(labels: {
  selectPage: string;
  selectRow: (row: T) => string;
}): DataColumn<T> {
  return {
    id: 'select',
    enableHiding: false,
    meta: { className: 'w-10 pr-0' },
    header: ({ table }) => (
      <Checkbox
        aria-label={labels.selectPage}
        checked={
          table.getIsAllPageRowsSelected() || (table.getIsSomePageRowsSelected() && 'indeterminate')
        }
        onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked === true)}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label={labels.selectRow(row.original)}
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onCheckedChange={(checked) => row.toggleSelected(checked === true)}
      />
    ),
  };
}

export function selectedIds(selection: RowSelectionState): string[] {
  return Object.entries(selection).flatMap(([id, selected]) => (selected ? [id] : []));
}

/** Barre des actions groupées, visible dès qu'une ligne est cochée (la sélection survit au changement de page). */
export function SelectionBar({
  selection,
  onClear,
  children,
}: {
  selection: RowSelectionState;
  onClear: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const count = selectedIds(selection).length;
  if (count === 0) return null;

  return (
    <section
      aria-label={t('dataTable.selection')}
      className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-accent px-3 py-2 text-sm text-accent-foreground"
    >
      <span className="font-medium" aria-live="polite">
        {t('dataTable.selected', { count })}
      </span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      <Button variant="ghost" size="sm" className="ml-auto" onClick={onClear}>
        <X />
        {t('dataTable.clearSelection')}
      </Button>
    </section>
  );
}
