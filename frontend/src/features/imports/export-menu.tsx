import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/api/error-message';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCan } from '@/features/auth';
import {
  exportList,
  type ExportFormat,
  type ExportResource,
  type ExportSeparator,
} from './imports-api';

const OPERATION = {
  clients: 'GET /exports/clients',
  projects: 'GET /exports/projects',
  tasks: 'GET /exports/tasks',
  invoices: 'GET /exports/invoices',
  expenses: 'GET /exports/expenses',
  salaries: 'GET /exports/salaries',
} as const satisfies Record<ExportResource, string>;

/**
 * Export de la liste affichée : mêmes filtres et même tri que l'écran, sans la pagination.
 * CSV (point-virgule pour Excel en français, virgule sinon) ou classeur Excel.
 */
export function ExportMenu({
  resource,
  filters,
  filtered,
}: {
  resource: ExportResource;
  /** Paramètres de la liste tels qu'envoyés à l'API. */
  filters: object;
  /** Des filtres sont actifs : le menu le rappelle. */
  filtered?: boolean;
}) {
  const { t } = useTranslation();
  const allowed = useCan(OPERATION[resource]);
  const [busy, setBusy] = useState(false);
  if (!allowed) return null;

  const run = async (format: ExportFormat, separator: ExportSeparator) => {
    setBusy(true);
    try {
      await exportList(resource, filters, format, separator);
      toast.success(t('exports.done'));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
          {busy ? t('exports.working') : t('exports.button')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal text-muted-foreground">
          {filtered ? t('exports.filtered') : t('exports.all')}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void run('xlsx', 'semicolon')}>
          <FileSpreadsheet aria-hidden />
          {t('exports.xlsx')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run('csv', 'semicolon')}>
          <FileText aria-hidden />
          <span className="flex flex-col">
            {t('exports.csvSemicolon')}
            <span className="text-xs text-muted-foreground">{t('exports.csvSemicolonHint')}</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run('csv', 'comma')}>
          <FileText aria-hidden />
          <span className="flex flex-col">
            {t('exports.csvComma')}
            <span className="text-xs text-muted-foreground">{t('exports.csvCommaHint')}</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <p className="px-2 py-1 text-xs text-muted-foreground">{t('exports.limit')}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
