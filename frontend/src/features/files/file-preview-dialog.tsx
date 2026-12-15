import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatBytes } from '@/lib/format';
import { canPreview, downloadFile, signedLink, type StoredFile } from './files-api';

/** Le lien signé vaut 5 minutes : on le redemande avant son expiration. */
const LINK_STALE_MS = 4 * 60_000;

/** Aperçu d'une image ou d'un PDF par lien signé ; les autres formats se téléchargent. */
export function FilePreviewDialog({
  file,
  onOpenChange,
}: {
  file: StoredFile | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={file !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        {file ? <Preview file={file} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Preview({ file }: { file: StoredFile }) {
  const { t } = useTranslation();
  const previewable = canPreview(file);
  const link = useQuery({
    queryKey: ['files', 'link', file.id, 'inline'],
    queryFn: () => signedLink(file.id ?? '', true),
    enabled: previewable && Boolean(file.id),
    staleTime: LINK_STALE_MS,
    gcTime: LINK_STALE_MS,
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate pr-6">{file.file_name}</DialogTitle>
        <DialogDescription>
          {[file.file_type, formatBytes(file.file_size)].filter(Boolean).join(' · ')}
        </DialogDescription>
      </DialogHeader>

      <div className="grid min-h-48 place-items-center overflow-hidden rounded-md border border-border bg-muted">
        {!previewable ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{t('files.preview.none')}</p>
        ) : link.isPending ? (
          <LoadingState rows={3} className="w-full p-4" />
        ) : link.isError ? (
          <ErrorState error={link.error} onRetry={() => void link.refetch()} />
        ) : file.category === 'image' ? (
          <img
            src={link.data}
            alt={file.file_name ?? ''}
            className="max-h-[70vh] w-auto object-contain"
          />
        ) : (
          <iframe
            src={link.data}
            title={file.file_name ?? ''}
            className="h-[70vh] w-full bg-background"
          />
        )}
      </div>

      <DialogFooter>
        {previewable && link.data ? (
          <Button variant="outline" asChild>
            <a href={link.data} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              {t('files.preview.newTab')}
            </a>
          </Button>
        ) : null}
        <Button onClick={() => void downloadFile(file)}>
          <Download />
          {t('files.download')}
        </Button>
      </DialogFooter>
    </>
  );
}
