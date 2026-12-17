import type { EntityManager } from 'typeorm';

/** PostgreSQL accepte au plus 65 535 paramètres par requête : 500 lignes laissent de la marge. */
const ROWS_PER_QUERY = 500;

/**
 * Insère des lignes par lots (une requête pour 500 lignes) au lieu d'une requête par ligne :
 * un import de 2 000 lignes passe de 2 000 allers-retours vers la base à 4.
 * `table` et `columns` sont des constantes du code, jamais des saisies : seules les valeurs
 * passent en paramètres.
 */
export async function insertRows(
  manager: EntityManager,
  table: string,
  columns: readonly string[],
  rows: ReadonlyArray<readonly unknown[]>,
): Promise<void> {
  for (let start = 0; start < rows.length; start += ROWS_PER_QUERY) {
    const params: unknown[] = [];
    const tuples = rows.slice(start, start + ROWS_PER_QUERY).map((row) => {
      if (row.length !== columns.length) {
        throw new Error(
          `insertRows(${table}) : ${row.length} valeurs pour ${columns.length} colonnes.`,
        );
      }
      const placeholders = row.map((value) => {
        params.push(value);
        return `$${params.length}`;
      });
      return `(${placeholders.join(', ')})`;
    });
    await manager.query(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${tuples.join(', ')}`,
      params,
    );
  }
}
