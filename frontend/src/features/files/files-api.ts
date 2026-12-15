import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { z } from 'zod';
import { api } from '@/api/client';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import { mediaUrl } from '@/api/media-url';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import { uploadMultipart, type UploadProgress } from '@/api/upload';
import { formatBytes } from '@/lib/format';

export type StoredFile = components['schemas']['File'];

export const FILE_PURPOSES = ['attachment', 'receipt', 'avatar', 'logo', 'cover'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];
/** Images publiques : un nouvel envoi remplace le précédent (un avatar par personne, un logo par entreprise). */
export type ImagePurpose = 'avatar' | 'logo' | 'cover';

export const FILE_CATEGORIES = [
  'image',
  'pdf',
  'document',
  'spreadsheet',
  'presentation',
  'archive',
  'text',
] as const;
export type FileCategory = (typeof FILE_CATEGORIES)[number];

export function isFileCategory(value: unknown): value is FileCategory {
  return typeof value === 'string' && (FILE_CATEGORIES as readonly string[]).includes(value);
}

const MB = 1024 * 1024;
const PROFILE_IMAGES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/**
 * Limites par usage, recopiées du serveur (file-types.ts) pour prévenir avant l'envoi.
 * Le serveur reste juge (signature du fichier, quota) : ses refus sont affichés tels quels.
 * `types` absent : tous formats acceptés (le serveur refuse les exécutables).
 */
export const UPLOAD_RULES: Record<FilePurpose, { maxBytes: number; types?: readonly string[] }> = {
  attachment: { maxBytes: 25 * MB },
  receipt: { maxBytes: 10 * MB, types: [...PROFILE_IMAGES, 'application/pdf'] },
  avatar: { maxBytes: 5 * MB, types: PROFILE_IMAGES },
  logo: { maxBytes: 5 * MB, types: ['image/jpeg', 'image/png'] },
  cover: { maxBytes: 5 * MB, types: PROFILE_IMAGES },
};

/** Parent d'une pièce jointe : exactement un (R5, INVALID_FILE_PARENT sinon). */
export interface FileParent {
  kind: 'project' | 'task' | 'article';
  id: string;
}

/** Contrôle local avant l'envoi : renvoie le message d'erreur, ou `null` si le fichier peut partir. */
export function checkUpload(file: File, purpose: FilePurpose, t: TFunction): string | null {
  const rules = UPLOAD_RULES[purpose];
  if (file.size === 0) return t('files.errors.empty');
  if (file.size > rules.maxBytes) {
    return t('files.errors.tooLarge', {
      size: formatBytes(file.size),
      max: formatBytes(rules.maxBytes),
    });
  }
  if (purpose !== 'attachment' && rules.types && !rules.types.includes(file.type)) {
    return t(`files.${purpose}.badType` as const);
  }
  return null;
}

const fileEnvelope = z.object({ data: z.object({ id: z.string() }).passthrough() });

export interface UploadInput {
  file: File;
  purpose: FilePurpose;
  parent?: FileParent;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
}

/** POST /files en multipart, avec progression. Le serveur choisit le stockage : le front n'en sait rien. */
export async function uploadFile({
  file,
  purpose,
  parent,
  onProgress,
  signal,
}: UploadInput): Promise<StoredFile> {
  const body = await uploadMultipart({
    path: '/files',
    form: () => {
      const form = new FormData();
      form.append('purpose', purpose);
      if (parent) form.append(`${parent.kind}_id`, parent.id);
      form.append('file', file);
      return form;
    },
    onProgress,
    signal,
  });
  // Réponse vérifiée plutôt que supposée (R9) : l'enveloppe { data } doit contenir l'identifiant.
  return fileEnvelope.parse(body).data as StoredFile;
}

export function uploadImage(purpose: ImagePurpose, file: File): Promise<StoredFile> {
  return uploadFile({ file, purpose });
}

/* ---------- Images publiques (avatar, logo, couverture) ---------- */

const PUBLIC_FILE_ID = /\/files\/public\/[0-9a-f-]{36}\/([0-9a-f-]{36})(?:[/?#]|$)/i;

/**
 * Identifiant du fichier d'une image publique, d'après son URL (`/api/v1/files/public/<entreprise>/<id>`).
 * GET /files ne liste pas les avatars ni les logos : l'URL est le seul moyen de le retrouver.
 */
export function publicFileId(path: string | null | undefined): string | null {
  return (path ? PUBLIC_FILE_ID.exec(path)?.[1] : undefined) ?? null;
}

/** Supprime l'image actuelle : le serveur vide alors l'URL de l'avatar, du logo ou de la couverture. */
export async function removeImage(path: string | null | undefined): Promise<void> {
  const id = publicFileId(path);
  if (!id) throw new Error('Image introuvable');
  unwrapVoid(await api.DELETE('/files/{id}', { params: { path: { id } } }));
}

/* ---------- Listes ---------- */

export interface FilesListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  category?: FileCategory;
  purpose?: 'attachment' | 'receipt';
  uploaded_by?: string;
}

export interface ParentFilesParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  category?: FileCategory;
}

/** Fabrique des clés de cache des fichiers (R20). */
export const fileKeys = {
  all: ['files'] as const,
  lists: () => [...fileKeys.all, 'list'] as const,
  list: (params: FilesListParams) => [...fileKeys.lists(), params] as const,
  parent: (parent: FileParent) => [...fileKeys.all, 'parent', parent.kind, parent.id] as const,
  parentList: (parent: FileParent, params: ParentFilesParams) =>
    [...fileKeys.parent(parent), params] as const,
};

export function useFilesList(params: FilesListParams) {
  return useQuery({
    queryKey: fileKeys.list(params),
    queryFn: async () => unwrapPage(await api.GET('/files', { params: { query: params } })),
    placeholderData: keepPreviousData,
  });
}

async function listParentFiles(parent: FileParent, query: ParentFilesParams) {
  switch (parent.kind) {
    case 'project':
      return unwrapPage(
        await api.GET('/projects/{projectId}/files', {
          params: { path: { projectId: parent.id }, query },
        }),
      );
    case 'task':
      return unwrapPage(
        await api.GET('/tasks/{taskId}/files', { params: { path: { taskId: parent.id }, query } }),
      );
    case 'article':
      return unwrapPage(
        await api.GET('/articles/{articleId}/files', {
          params: { path: { articleId: parent.id }, query },
        }),
      );
  }
}

export function useParentFiles(parent: FileParent, params: ParentFilesParams) {
  return useQuery({
    queryKey: fileKeys.parentList(parent, params),
    queryFn: () => listParentFiles(parent, params),
    placeholderData: keepPreviousData,
  });
}

/** Après un envoi ou une suppression : listes de fichiers et quota de l'entreprise. */
export function useInvalidateFiles() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: fileKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['company', 'usage'] });
  };
}

export function useDeleteFile() {
  const invalidate = useInvalidateFiles();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/files/{id}', { params: { path: { id } } })),
    onSuccess: invalidate,
  });
}

/* ---------- Lien signé ---------- */

const linkSchema = z.object({ url: z.string(), expires_at: z.string().optional() });

/**
 * Lien signé de 5 minutes, sans en-tête d'authentification : utilisable dans <img>, <iframe> ou un
 * nouvel onglet. Il pointe toujours vers l'API, quel que soit le stockage du fichier.
 */
export async function signedLink(id: string, inline: boolean): Promise<string> {
  // Réponse décrite librement par le contrat : vérifiée ici (R9).
  const { url } = linkSchema.parse(
    unwrap(await api.POST('/files/{id}/link', { params: { path: { id }, query: { inline } } })),
  );
  const resolved = mediaUrl(url);
  if (!resolved) throw new Error('Lien de fichier invalide');
  return resolved;
}

/** Téléchargement : un lien signé « attachment » ouvert par une ancre, sans quitter la page. */
export async function downloadFile(file: StoredFile): Promise<void> {
  if (!file.id) return;
  const href = await signedLink(file.id, false);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = file.file_name ?? '';
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

/** Aperçu dans le navigateur : images et PDF seulement (le serveur refuse `inline` pour le reste). */
export function canPreview(file: StoredFile): boolean {
  return file.category === 'image' || file.category === 'pdf';
}

/* ---------- Erreurs ---------- */

const quotaMeta = z.object({
  used_bytes: z.number(),
  quota_bytes: z.number(),
  file_size: z.number(),
});

/**
 * Message lisible d'un refus d'envoi. Le dépassement de quota est reformulé avec les tailles
 * de `error.meta` ; les autres refus (taille, format, virus) gardent le message du serveur.
 */
export function uploadErrorMessage(error: unknown, t: TFunction): string {
  if (isApiError(error) && error.is('STORAGE_QUOTA_EXCEEDED')) {
    const meta = quotaMeta.safeParse(error.meta);
    if (meta.success) {
      const { used_bytes, quota_bytes, file_size } = meta.data;
      return t('files.errors.quota', {
        size: formatBytes(file_size),
        used: formatBytes(used_bytes),
        quota: formatBytes(quota_bytes),
        free: formatBytes(Math.max(0, quota_bytes - used_bytes)),
      });
    }
    return t('files.errors.quotaShort');
  }
  return errorMessage(error, t);
}
