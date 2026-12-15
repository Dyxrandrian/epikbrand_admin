import { useId, useRef, useState } from 'react';
import { CheckCircle2, RotateCcw, UploadCloud, X } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatBytes, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  checkUpload,
  uploadErrorMessage,
  uploadFile,
  UPLOAD_RULES,
  useInvalidateFiles,
  type FileParent,
  type StoredFile,
} from './files-api';

type ItemStatus = 'uploading' | 'done' | 'error';

interface QueueItem {
  key: string;
  file: File;
  status: ItemStatus;
  ratio: number;
  error: string | null;
  controller: AbortController | null;
}

interface FileUploaderProps {
  purpose: 'attachment' | 'receipt';
  /** Obligatoire pour une pièce jointe (projet, tâche ou article). */
  parent?: FileParent;
  onUploaded?: (file: StoredFile) => void;
  disabled?: boolean;
  className?: string;
}

/** Les envois réussis disparaissent de la file après ce délai ; les échecs restent jusqu'à décision. */
const DONE_VISIBLE_MS = 2500;

/**
 * Zone d'envoi : glisser-déposer ou choix de fichiers, contrôle des limites avant l'envoi,
 * progression par fichier, annulation et nouvel essai. Les refus du serveur (quota, format,
 * virus) s'affichent sous le fichier concerné.
 */
export function FileUploader({
  purpose,
  parent,
  onUploaded,
  disabled,
  className,
}: FileUploaderProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const hintId = useId();
  const counter = useRef(0);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const invalidate = useInvalidateFiles();
  const rules = UPLOAD_RULES[purpose];

  const patch = (key: string, changes: Partial<QueueItem>) =>
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...changes } : item)),
    );
  const drop = (key: string) => setItems((current) => current.filter((item) => item.key !== key));

  const start = async (key: string, file: File) => {
    const controller = new AbortController();
    patch(key, { status: 'uploading', ratio: 0, error: null, controller });
    try {
      const stored = await uploadFile({
        file,
        purpose,
        parent,
        signal: controller.signal,
        onProgress: ({ ratio }) => patch(key, { ratio }),
      });
      patch(key, { status: 'done', ratio: 1, controller: null });
      invalidate();
      onUploaded?.(stored);
      window.setTimeout(() => drop(key), DONE_VISIBLE_MS);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        drop(key);
        return;
      }
      patch(key, { status: 'error', error: uploadErrorMessage(error, t), controller: null });
    }
  };

  const add = (files: FileList | File[] | null) => {
    if (!files || disabled) return;
    const list = Array.from(files);
    const accepted: QueueItem[] = [];
    for (const file of list) {
      counter.current += 1;
      const key = `${counter.current}-${file.name}`;
      const problem = checkUpload(file, purpose, t);
      accepted.push({
        key,
        file,
        status: problem ? 'error' : 'uploading',
        ratio: 0,
        error: problem,
        controller: null,
      });
    }
    setItems((current) => [...current, ...accepted]);
    for (const item of accepted) {
      if (!item.error) void start(item.key, item.file);
    }
    if (list.length > 1) toast.message(t('files.uploader.queued', { count: list.length }));
  };

  return (
    <div className={cn('space-y-3', className)}>
      <label
        htmlFor={inputId}
        className={cn(
          'relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border px-4 py-6 text-center transition-colors hover:bg-muted/50 has-focus-visible:ring-2 has-focus-visible:ring-ring',
          dragging && 'border-primary bg-accent',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        <UploadCloud className="size-6 text-muted-foreground" aria-hidden />
        <span className="text-sm font-medium text-foreground">{t('files.uploader.drop')}</span>
        <span id={hintId} className="text-xs text-muted-foreground">
          {purpose === 'receipt'
            ? t('files.receipt.hint', { max: formatBytes(rules.maxBytes) })
            : t('files.uploader.hint', { max: formatBytes(rules.maxBytes) })}
        </span>
        <input
          id={inputId}
          type="file"
          multiple
          disabled={disabled}
          accept={rules.types?.join(',')}
          aria-describedby={hintId}
          // Le champ couvre toute la zone : un fichier déposé y arrive nativement (événement change).
          className="absolute inset-0 cursor-pointer opacity-0"
          onDragEnter={() => setDragging(true)}
          onDragLeave={() => setDragging(false)}
          onDrop={() => setDragging(false)}
          onChange={(event) => {
            add(event.target.files);
            // Permet de choisir à nouveau le même fichier.
            event.target.value = '';
          }}
        />
      </label>

      {items.length > 0 ? (
        <ul className="space-y-2" aria-label={t('files.uploader.queue')}>
          {items.map((item) => (
            <li key={item.key} className="rounded-md border border-border px-3 py-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                  {item.file.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {item.status === 'uploading'
                    ? formatPercent(item.ratio, 0)
                    : formatBytes(item.file.size)}
                </span>
                {item.status === 'done' ? (
                  <CheckCircle2
                    className="size-4 shrink-0 text-primary"
                    aria-label={t('files.uploader.done')}
                  />
                ) : null}
                {item.status === 'error' && !checkUpload(item.file, purpose, t) ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t('files.uploader.retry', { name: item.file.name })}
                    onClick={() => void start(item.key, item.file)}
                  >
                    <RotateCcw />
                  </Button>
                ) : null}
                {item.status !== 'done' ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={
                      item.status === 'uploading'
                        ? t('files.uploader.cancel', { name: item.file.name })
                        : t('files.uploader.dismiss', { name: item.file.name })
                    }
                    onClick={() =>
                      item.status === 'uploading' ? item.controller?.abort() : drop(item.key)
                    }
                  >
                    <X />
                  </Button>
                ) : null}
              </div>
              {item.status === 'uploading' ? (
                <progress
                  value={item.ratio}
                  max={1}
                  aria-label={t('files.uploader.progress', { name: item.file.name })}
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
                />
              ) : null}
              {item.error ? (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  {item.error}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
