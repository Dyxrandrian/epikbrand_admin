import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ImageIcon, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { mediaUrl } from '@/api/media-url';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { formatBytes } from '@/lib/format';
import {
  IMAGE_RULES,
  publicFileId,
  removeImage,
  uploadImage,
  type ImagePurpose,
} from './files-api';

interface ImageUploadProps {
  purpose: ImagePurpose;
  /** Chemin renvoyé par l'API (`avatar_url`, `logo_url`). */
  currentPath: string | null | undefined;
  /** Texte de remplacement : initiales pour un avatar. */
  fallback: string;
  /** Après un envoi ou une suppression réussis : relire la ressource qui porte l'URL. */
  onChanged: () => Promise<unknown> | void;
  disabled?: boolean;
}

/** Choix, envoi et suppression d'une image publique (avatar ou logo), avec contrôle du format et du poids. */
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
  const [confirmOpen, setConfirmOpen] = useState(false);
  const rules = IMAGE_RULES[purpose];
  const src = mediaUrl(currentPath);

  const upload = useMutation({
    mutationFn: (file: File) => uploadImage(purpose, file),
    onSuccess: async () => {
      await onChanged();
      toast.success(t(`files.${purpose}.updated`));
    },
    onError: (caught) => setError(errorMessage(caught, t)),
  });

  const pick = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!rules.types.includes(file.type)) {
      setError(t(`files.${purpose}.badType`));
      return;
    }
    if (file.size > rules.maxBytes) {
      setError(t('files.tooLarge', { max: formatBytes(rules.maxBytes) }));
      return;
    }
    upload.mutate(file);
  };

  const remove = async () => {
    await removeImage(currentPath);
    await onChanged();
    toast.success(t(`files.${purpose}.removed`));
  };

  const busy = upload.isPending;

  return (
    <div className="flex flex-wrap items-center gap-4">
      {purpose === 'avatar' ? (
        <Avatar className="size-16">
          {src ? <AvatarImage src={src} alt="" /> : null}
          <AvatarFallback className="text-lg">{fallback}</AvatarFallback>
        </Avatar>
      ) : (
        <div className="grid size-20 place-items-center overflow-hidden rounded-lg border border-border bg-muted">
          {src ? (
            <img src={src} alt="" className="size-full object-contain" />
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
            {busy ? t('actions.working') : src ? t('files.replace') : t('files.choose')}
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
        <p className="text-xs text-muted-foreground">
          {t(`files.${purpose}.hint`, { max: formatBytes(rules.maxBytes) })}
        </p>
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
        <input
          ref={input}
          type="file"
          accept={rules.types.join(',')}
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
        title={t(`files.${purpose}.removeTitle`)}
        confirmLabel={t('files.remove')}
        onConfirm={remove}
      />
    </div>
  );
}
