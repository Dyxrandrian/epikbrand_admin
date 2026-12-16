import { useState, type ReactNode } from 'react';
import { Link, type LinkProps } from '@tanstack/react-router';
import { ArrowUpRight, Info, Table2, ChartColumn } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface TableView {
  columns: string[];
  rows: ReactNode[][];
  /** Colonnes numériques (alignées à droite, chiffres tabulaires). */
  numeric?: number[];
}

/**
 * Carte d'un widget : titre, définition du calcul, lien vers le module, et une vue tableau
 * équivalente au graphique (lisible sans couleur ni survol).
 */
export function ChartCard({
  title,
  definition,
  link,
  table,
  actions,
  className,
  children,
}: {
  title: string;
  definition?: string;
  link?: { to: LinkProps['to']; search?: LinkProps['search']; label: string };
  table?: TableView;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [asTable, setAsTable] = useState(false);
  return (
    <section
      aria-label={title}
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground',
        className,
      )}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          {definition ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t('dashboards.definitionOf', { title })}
                  className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Info className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-72">{definition}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {table ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground"
              aria-pressed={asTable}
              aria-label={asTable ? t('dashboards.showChart') : t('dashboards.showTable')}
              title={asTable ? t('dashboards.showChart') : t('dashboards.showTable')}
              onClick={() => setAsTable((value) => !value)}
            >
              {asTable ? <ChartColumn /> : <Table2 />}
            </Button>
          ) : null}
          {link ? (
            <Button asChild variant="ghost" size="icon" className="size-7 text-muted-foreground">
              <Link to={link.to} search={link.search} aria-label={link.label} title={link.label}>
                <ArrowUpRight />
              </Link>
            </Button>
          ) : null}
        </div>
      </header>
      {asTable && table ? <DataTableView table={table} caption={title} /> : children}
    </section>
  );
}

function DataTableView({ table, caption }: { table: TableView; caption: string }) {
  const { t } = useTranslation();
  if (table.rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('dashboards.noData')}</p>;
  }
  const numeric = new Set(table.numeric ?? []);
  return (
    <div className="max-h-80 overflow-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            {table.columns.map((column, index) => (
              <th
                key={column}
                scope="col"
                className={cn(
                  'py-1.5 pr-3 font-medium',
                  numeric.has(index) ? 'text-right' : 'text-left',
                )}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-border/60 last:border-0">
              {row.map((cell, index) => (
                <td
                  key={index}
                  className={cn(
                    'py-1.5 pr-3',
                    numeric.has(index) ? 'text-right tabular-nums' : 'text-left',
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Légende : une pastille de la forme de la marque (trait pour une ligne, carré pour une barre). */
export function Legend({
  items,
}: {
  items: { label: string; color: string; shape?: 'line' | 'square' }[];
}) {
  if (items.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={item.shape === 'line' ? 'h-0.5 w-3 rounded-full' : 'size-2.5 rounded-[3px]'}
            style={{ background: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** Message d'un widget sans donnée sur la période. */
export function NoData({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <p className="flex min-h-24 flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
      {children ?? t('dashboards.noData')}
    </p>
  );
}
