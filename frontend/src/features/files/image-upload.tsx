import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ImageIcon, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { mediaUrl } from '@/api/media-url';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { formatBytes, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  checkUpload,
  publicFileId,
  removeImage,
  uploadErrorMessage,
  uploadFile,
  UPLOAD_RULES,
  useInvalidateFiles,
  type ImagePurpose,
} from './files-api';

interface ImageUploadProps {
  purpose: ImagePurpose;
  /** Chemin renvoyé par l'API (`avatar_url`, `logo_url`, `cover_url`). */
  currentPath: string | null | undefined;
  /** Texte de remplacement : initiales pour un avatar. */
  fallback: string;
  /** Après un envoi ou une suppression réussis : relire la ressource qui porte l'URL. */
  onChanged: () => Promise<unknown> | void;
  disabled?: boolean;
}

/**
 * Choix, envoi et suppression d'une image publique (avatar, logo, couverture), avec contrôle du
 * format et du poids, progression et refus du serveur (quota) lisibles.
 */
export function ImageUpload({
  purpose,
  currentPath,
  fallback,
  onChanged,
  disabled,
}: ImageUploadProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ratio, setRatio] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const invalidate = useInvalidateFiles();
  const rules = UPLOAD_RULES[purpose];
  const src = mediaUrl(currentPath);

  const upload = useMutation({
    mutationFn: (file: File) =>
      uploadFile({ file, purpose, onProgress: (progress) => setRatio(progress.ratio) }),
    onSuccess: async () => {
      invalidate();
      await onChanged();
      toast.success(t(`files.${purpose}.updated` as const));
    },
    onError: (caught) => setError(uploadErrorMessage(caught, t)),
    onSettled: () => setRatio(0),
  });

  const pick = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    const problem = checkUpload(file, purpose, t);
    if (problem) {
      setError(problem);
      return;
    }
    upload.mutate(file);
  };

  const remove = async () => {
    await removeImage(currentPath);
    invalidate();
    await onChanged();
    toast.success(t(`files.${purpose}.removed` as const));
  };

  const busy = upload.isPending;

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-4',
        purpose === 'cover' && 'flex-col items-stretch',
      )}
    >
      {purpose === 'avatar' ? (
        <Avatar className="size-16">
          {src ? <AvatarImage src={src} alt="" /> : null}
          <AvatarFallback className="text-lg">{fallback}</AvatarFallback>
        </Avatar>
      ) : (
        <div
          className={cn(
            'grid place-items-center overflow-hidden rounded-lg border border-border bg-muted',
            purpose === 'cover' ? 'aspect-[3/1] w-full' : 'size-20',
          )}
        >
          {src ? (
            <img
              src={src}
              alt=""
              className={cn('size-full', purpose === 'cover' ? 'object-cover' : 'object-contain')}
            />
          ) : (
            <ImageIcon className="size-6 text-muted-foreground" aria-hidden />
          )}
        </div>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || busy}
            onClick={() => input.current?.click()}
          >
            <Upload />
            {busy
              ? t('files.uploading', { percent: formatPercent(ratio, 0) })
              : src
                ? t('files.replace')
                : t('files.choose')}
          </Button>
          {publicFileId(currentPath) ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || busy}
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 />
              {t('files.remove')}
            </Button>
          ) : null}
        </div>
        {busy ? (
          <progress
            value={ratio}
            max={1}
            aria-label={t('files.uploadProgress')}
            className="h-1.5 w-40 overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
          />
        ) : null}
        <p className="text-xs text-muted-foreground">
          {t(`files.${purpose}.hint` as const, { max: formatBytes(rules.maxBytes) })}
        </p>
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
        <input
          ref={input}
          type="file"
          accept={rules.types?.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            pick(event.target.files?.[0]);
            // Permet de choisir à nouveau le même fichier après une erreur.
            event.target.value = '';
          }}
        />
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="destructive"
        title={t(`files.${purpose}.removeTitle` as const)}
        confirmLabel={t('files.remove')}
        onConfirm={remove}
      />
    </div>
  );
}
