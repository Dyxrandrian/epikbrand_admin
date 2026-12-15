/** Champ texte facultatif → valeur du DTO : une saisie vide efface la valeur (`null`). */
export function toNullable(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Valeur de l'API → champ texte. */
export function fromNullable(value: string | null | undefined): string {
  return value ?? '';
}

/** Même motif que le backend pour un numéro de téléphone. */
export const PHONE_PATTERN = /^[0-9+()\-.\s]{5,30}$/;
