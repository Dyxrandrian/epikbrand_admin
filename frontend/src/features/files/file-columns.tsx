import { useState } from 'react';
import {
  Download,
  Eye,
  File as FileIcon,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  MoreHorizontal,
  Presentation,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import type { DataColumn } from '@/components/data/table-features';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore, useCan } from '@/features/auth';
import { formatBytes, formatDate } from '@/lib/format';
import {
  canPreview,
  downloadFile,
  isFileCategory,
  useDeleteFile,
  type FileCategory,
  type StoredFile,
} from './files-api';

const CATEGORY_ICONS: Record<FileCategory, LucideIcon> = {
  image: FileImage,
  pdf: FileText,
  document: FileText,
  spreadsheet: FileSpreadsheet,
  presentation: Presentation,
  archive: FileArchive,
  text: FileText,
};

export function fileIcon(file: StoredFile): LucideIcon {
  return isFileCategory(file.category) ? CATEGORY_ICONS[file.category] : FileIcon;
}

function uploaderName(file: StoredFile): string | null {
  const name = file.uploader?.name;
  return typeof name === 'string' ? name : null;
}

/** Colonnes d'une liste de fichiers ; l'ouverture d'un fichier passe par l'aperçu. */
export function fileColumns(
  t: TFunction,
  onPreview: (file: StoredFile) => void,
): DataColumn<StoredFile>[] {
  return [
    {
      id: 'file_name',
      enableSorting: true,
      enableHiding: false,
      header: t('files.columns.name'),
      meta: { label: t('files.columns.name') },
      cell: ({ row }) => {
        const Icon = fileIcon(row.original);
        return (
          <button
            type="button"
            onClick={() => onPreview(row.original)}
            className="flex max-w-full items-center gap-2 rounded-sm text-left font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{row.original.file_name}</span>
          </button>
        );
      },
    },
    {
      id: 'category',
      header: t('files.columns.type'),
      meta: { label: t('files.columns.type') },
      cell: ({ row }) =>
        isFileCategory(row.original.category)
          ? t(`files.categories.${row.original.category}` as const)
          : row.original.file_type,
    },
    {
      id: 'file_size',
      enableSorting: true,
      header: t('files.columns.size'),
      meta: {
        label: t('files.columns.size'),
        className: 'whitespace-nowrap text-right tabular-nums',
      },
      cell: ({ row }) => formatBytes(row.original.file_size),
    },
    {
      id: 'uploader',
      header: t('files.columns.uploader'),
      meta: { label: t('files.columns.uploader') },
      cell: ({ row }) => uploaderName(row.original),
    },
    {
      id: 'created_at',
      enableSorting: true,
      header: t('files.columns.createdAt'),
      meta: { label: t('files.columns.createdAt'), className: 'whitespace-nowrap tabular-nums' },
      cell: ({ row }) => (row.original.created_at ? formatDate(row.original.created_at) : null),
    },
    {
      id: 'actions',
      enableHiding: false,
      header: () => <span className="sr-only">{t('files.columns.actions')}</span>,
      meta: { className: 'w-12 text-right' },
      cell: ({ row }) => <FileActions file={row.original} onPreview={onPreview} />,
    },
  ];
}

/** Aperçu, téléchargement, suppression (l'auteur, ou un admin ou manager : FileService). */
export function FileActions({
  file,
  onPreview,
}: {
  file: StoredFile;
  onPreview: (file: StoredFile) => void;
}) {
  const { t } = useTranslation();
  const selfId = useAuthStore((s) => s.profile?.id);
  const privileged = useCan('files.any');
  const remove = useDeleteFile();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const name = file.file_name ?? '';
  const canDelete = privileged || (selfId !== undefined && file.uploaded_by === selfId);

  const download = () =>
    downloadFile(file).catch((error: unknown) => toast.error(errorMessage(error, t)));

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('files.actionsFor', { name })}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canPreview(file) ? (
            <DropdownMenuItem onSelect={() => onPreview(file)}>
              <Eye />
              {t('files.preview.action')}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => void download()}>
            <Download />
            {t('files.download')}
          </DropdownMenuItem>
          {canDelete ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                <Trash2 />
                {t('files.delete')}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        tone="destructive"
        title={t('files.deleteTitle', { name })}
        description={t('files.deleteDescription')}
        confirmLabel={t('files.delete')}
        onConfirm={async () => {
          await remove.mutateAsync(file.id ?? '');
          toast.success(t('files.deleted', { name }));
        }}
      />
    </>
  );
}
