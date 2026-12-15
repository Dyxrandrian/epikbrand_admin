import { useMemo, useState } from 'react';
import { getRouteApi } from '@tanstack/react-router';
import { FolderOpen, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/data-table';
import {
  ResetFilters,
  SearchFilter,
  SegmentedFilter,
  SelectFilter,
  type FilterOption,
} from '@/components/data/filter-bar';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';
import { Field } from '@/components/forms/field';
import { Page } from '@/components/page';
import { ProjectPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuthStore, useCan } from '@/features/auth';
import { fileColumns } from './file-columns';
import { FilePreviewDialog } from './file-preview-dialog';
import { FileUploader } from './file-uploader';
import { FILE_CATEGORIES, useFilesList, type FileCategory, type StoredFile } from './files-api';
import type { FilesSearch } from './files-search';

const route = getRouteApi('/app/files');

type Scope = 'all' | 'mine';

/** Pièces jointes et reçus accessibles à la personne connectée, tous projets confondus. */
export function FilesPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const selfId = useAuthStore((s) => s.profile?.id);
  const canUpload = useCan('POST /files');
  const [preview, setPreview] = useState<StoredFile | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const files = useFilesList({
    page: search.page,
    per_page: search.per_page ?? DEFAULT_PER_PAGE,
    q: search.q,
    sort: search.sort ?? '-created_at',
    category: search.category,
    purpose: search.purpose,
    uploaded_by: search.mine ? selfId : undefined,
  });

  const setSearch = (patch: Partial<FilesSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  const columns = useMemo(() => fileColumns(t, setPreview), [t]);
  const filtersActive = Boolean(search.q || search.category || search.purpose || search.mine);
  const resetFilters = () =>
    setSearch({ q: undefined, category: undefined, purpose: undefined, mine: undefined });

  const categoryOptions: FilterOption<FileCategory>[] = FILE_CATEGORIES.map((category) => ({
    value: category,
    label: t(`files.categories.${category}` as const),
  }));
  const purposeOptions: FilterOption<'attachment' | 'receipt'>[] = [
    { value: 'attachment', label: t('files.purposes.attachment') },
    { value: 'receipt', label: t('files.purposes.receipt') },
  ];
  const scopeOptions: FilterOption<Scope>[] = [
    { value: 'all', label: t('files.scope.all') },
    { value: 'mine', label: t('files.scope.mine') },
  ];

  return (
    <Page
      title={t('files.title')}
      description={t('files.description')}
      actions={
        canUpload ? (
          <Button onClick={() => setUploadOpen(true)}>
            <Upload />
            {t('files.upload')}
          </Button>
        ) : null
      }
    >
      <DataTable
        tableId="files"
        columns={columns}
        data={files.data?.items}
        getRowId={(file) => file.id ?? ''}
        meta={files.data?.meta}
        status={files.status}
        error={files.error}
        onRetry={() => void files.refetch()}
        isFetching={files.isFetching && files.isPlaceholderData}
        sort={search.sort ?? '-created_at'}
        onSortChange={(sort) => setSearch({ sort })}
        onPageChange={(page) => setSearch({ page }, true)}
        onPerPageChange={(per_page) => setSearch({ per_page })}
        toolbar={
          <>
            <SearchFilter
              value={search.q}
              onChange={(q) => setSearch({ q })}
              placeholder={t('files.searchPlaceholder')}
            />
            <SegmentedFilter
              label={t('files.scope.label')}
              value={search.mine ? 'mine' : 'all'}
              options={scopeOptions}
              onChange={(scope) => setSearch({ mine: scope === 'mine' ? true : undefined })}
            />
            <SelectFilter
              label={t('files.columns.type')}
              value={search.category}
              options={categoryOptions}
              onChange={(category) => setSearch({ category })}
            />
            <SelectFilter
              label={t('files.purposes.label')}
              value={search.purpose}
              options={purposeOptions}
              onChange={(purpose) => setSearch({ purpose })}
            />
            <ResetFilters active={filtersActive} onReset={resetFilters} />
          </>
        }
        empty={
          <EmptyState
            icon={FolderOpen}
            title={filtersActive ? t('files.emptyFiltered') : t('files.empty')}
            description={filtersActive ? undefined : t('files.emptyHint')}
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  {t('filters.reset')}
                </Button>
              ) : canUpload ? (
                <Button size="sm" onClick={() => setUploadOpen(true)}>
                  <Upload />
                  {t('files.upload')}
                </Button>
              ) : undefined
            }
          />
        }
      />

      <FilePreviewDialog file={preview} onOpenChange={(open) => !open && setPreview(null)} />
      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />
    </Page>
  );
}

/** Une pièce jointe se rattache toujours à un parent : on choisit d'abord le projet. */
function UploadDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [projectId, setProjectId] = useState<string | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setProjectId(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('files.uploadTitle')}</DialogTitle>
          <DialogDescription>{t('files.uploadDescription')}</DialogDescription>
        </DialogHeader>
        <Field label={t('files.project')} required>
          {(control) => <ProjectPicker {...control} value={projectId} onChange={setProjectId} />}
        </Field>
        {projectId ? (
          <FileUploader
            key={projectId}
            purpose="attachment"
            parent={{ kind: 'project', id: projectId }}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{t('files.chooseProjectFirst')}</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('files.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
