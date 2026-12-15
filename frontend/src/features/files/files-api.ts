import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, unwrapVoid } from '@/api/unwrap';

export type StoredFile = components['schemas']['File'];

/** Images publiques : un nouvel envoi remplace le précédent (un avatar par personne, un logo par entreprise). */
export type ImagePurpose = 'avatar' | 'logo';

/** Mêmes limites que le serveur (file-types.ts) : on prévient avant l'envoi plutôt qu'après. */
export const IMAGE_RULES: Record<ImagePurpose, { maxBytes: number; types: readonly string[] }> = {
  avatar: { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  logo: { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png'] },
};

export async function uploadImage(purpose: ImagePurpose, file: File): Promise<StoredFile> {
  return unwrap(
    await api.POST('/files', {
      // Le contrat décrit le fichier comme une chaîne (binaire) ; il part en multipart ci-dessous.
      body: { purpose, file: file as unknown as string },
      bodySerializer: () => {
        const form = new FormData();
        form.append('purpose', purpose);
        form.append('file', file);
        return form;
      },
    }),
  );
}

const PUBLIC_FILE_ID = /\/files\/public\/[0-9a-f-]{36}\/([0-9a-f-]{36})(?:[/?#]|$)/i;

/**
 * Identifiant du fichier d'une image publique, d'après son URL (`/api/v1/files/public/<entreprise>/<id>`).
 * GET /files ne liste pas les avatars ni les logos : l'URL est le seul moyen de le retrouver.
 */
export function publicFileId(path: string | null | undefined): string | null {
  return (path ? PUBLIC_FILE_ID.exec(path)?.[1] : undefined) ?? null;
}

/** Supprime l'image actuelle : le serveur vide alors l'URL de l'avatar ou du logo. */
export async function removeImage(path: string | null | undefined): Promise<void> {
  const id = publicFileId(path);
  if (!id) throw new Error('Image introuvable');
  unwrapVoid(await api.DELETE('/files/{id}', { params: { path: { id } } }));
}
