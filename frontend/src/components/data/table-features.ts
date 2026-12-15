import {
  columnVisibilityFeature,
  metaHelper,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table';

/** Métadonnées d'une colonne des tableaux de l'application. */
export interface DataColumnMeta {
  /** Libellé de la colonne dans le menu « Colonnes » et pour les lecteurs d'écran. */
  label?: string;
  /** Classes de l'en-tête et des cellules (alignement des montants, largeur…). */
  className?: string;
}

/**
 * Fonctions de TanStack Table utilisées par les listes : tri, colonnes masquables, sélection.
 * Pas de modèle de tri ni de pagination côté client : le serveur trie et pagine (R3).
 */
export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
  columnMeta: metaHelper<DataColumnMeta>(),
});

export type DataTableFeatures = typeof dataTableFeatures;

/** Colonne d'un tableau de données. Sans `accessor` : l'`id` d'une colonne triable est le champ `sort` de l'API. */
export type DataColumn<T extends RowData> = ColumnDef<DataTableFeatures, T>;
