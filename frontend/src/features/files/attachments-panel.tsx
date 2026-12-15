import { useMemo, useState } from 'react';
import { Paperclip } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/data-table';
import { Section } from '@/components/section';
import { EmptyState } from '@/components/states/empty-state';
import { fileColumns } from './file-columns';
import { FilePreviewDialog } from './file-preview-dialog';
import { FileUploader } from './file-uploader';
import { useParentFiles, type FileParent, type StoredFile } from './files-api';

const PER_PAGE = 25;

/**
 * Pièces jointes d'un projet, d'une tâche ou d'un article : envoi, liste, aperçu, suppression.
 * À poser dans la fiche du parent (modules Projets, Tâches, Base de connaissance).
 */
export function AttachmentsPanel({
  parent,
  canUpload = true,
  title,
}: {
  parent: FileParent;
  canUpload?: boolean;
  title?: string;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<string | undefined>('-created_at');
  const [preview, setPreview] = useState<StoredFile | null>(null);
  const files = useParentFiles(parent, { page, per_page: PER_PAGE, sort });
  const columns = useMemo(() => fileColumns(t, setPreview), [t]);

  return (
    <Section title={title ?? t('files.attachments')}>
      {canUpload ? <FileUploader purpose="attachment" parent={parent} /> : null}
      <DataTable
        tableId={`attachments-${parent.kind}`}
        columns={columns}
        data={files.data?.items}
        getRowId={(file) => file.id ?? ''}
        meta={files.data?.meta}
        status={files.status}
        error={files.error}
        onRetry={() => void files.refetch()}
        isFetching={files.isFetching && files.isPlaceholderData}
        sort={sort}
        onSortChange={setSort}
        onPageChange={setPage}
        empty={<EmptyState icon={Paperclip} title={t('files.emptyAttachments')} />}
      />
      <FilePreviewDialog file={preview} onOpenChange={(open) => !open && setPreview(null)} />
    </Section>
  );
}
