import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { SummaryOptions } from './summaries.js';

const MAX_SEARCH_WORDS = 5;

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function searchWords(q: string | undefined): string[] {
  if (!q) return [];
  return q.split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_WORDS);
}

/**
 * `textExpression` : expression SQL (texte brut, sans accents ni minuscules appliqués).
 * Elle doit être identique à celle de l'index correspondant pour qu'il serve.
 */
export function applyWordSearch<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  textExpression: string,
  q: string | undefined,
): void {
  searchWords(q).forEach((word, index) => {
    const param = `search_${index}`;
    qb.andWhere(
      `immutable_unaccent(lower(${textExpression})) LIKE '%' || immutable_unaccent(lower(CAST(:${param} AS text))) || '%'`,
      { [param]: escapeLike(word) },
    );
  });
}

/**
 * Recherche qui s'appuie sur les index idx_search_* de PostSchema.
 * `column` : la colonne indexée, entre guillemets (ex. "project"."title").
 */
export function applyIndexedWordSearch<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  column: string,
  q: string | undefined,
): void {
  searchWords(q).forEach((word, index) => {
    const param = `isearch_${index}`;
    qb.andWhere(
      `f_unaccent(${column}) ILIKE '%' || f_unaccent(CAST(:${param} AS text)) || '%'`,
      { [param]: escapeLike(word) },
    );
  });
}

export interface SearchColumn {
  /** Expression SQL de la colonne (alias entre guillemets), ex. "client"."company_name". */
  sql: string;
  /** false : pas de normalisation des accents (colonne indexée telle quelle). */
  unaccent?: boolean;
  /** false : pas de tolérance aux fautes de frappe. */
  fuzzy?: boolean;
}

/**
 * Recherche globale : chaque mot doit apparaître dans au moins une colonne, accents et casse
 * ignorés. Dès 4 lettres, une faute de frappe est tolérée (word_similarity, servi par l'index trigramme).
 */
export function applyGlobalSearch<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  columns: readonly SearchColumn[],
  q: string,
): void {
  searchWords(q).forEach((word, index) => {
    const exact = `gword_${index}`;
    const fuzzy = `gfuzzy_${index}`;
    const clauses: string[] = [];

    for (const column of columns) {
      const unaccent = column.unaccent !== false;
      const left = unaccent ? `f_unaccent(${column.sql})` : column.sql;
      const right = unaccent ? `f_unaccent(CAST(:${exact} AS text))` : `CAST(:${exact} AS text)`;
      clauses.push(`${left} ILIKE '%' || ${right} || '%'`);
      if (unaccent && column.fuzzy !== false && word.length >= 4) {
        clauses.push(`f_unaccent(CAST(:${fuzzy} AS text)) <% ${left}`);
      }
    }
    qb.andWhere(`(${clauses.join(' OR ')})`, { [exact]: escapeLike(word), [fuzzy]: word });
  });
}

/** Score de pertinence sur la colonne « titre » : exact 3, début 2, contient 1, sinon 0. */
export function relevanceSql(columnSql: string): string {
  const column = `f_unaccent(${columnSql})`;
  return `(CASE
    WHEN lower(${column}) = lower(f_unaccent(CAST(:grank AS text))) THEN 3
    WHEN ${column} ILIKE f_unaccent(CAST(:grankLike AS text)) || '%' THEN 2
    WHEN ${column} ILIKE '%' || f_unaccent(CAST(:grankLike AS text)) || '%' THEN 1
    ELSE 0 END)`;
}

/**
 * Filtre (ids), recherche (q), tri (pertinence puis récence) et limite d'un résumé.
 * À appeler sur un builder dont les colonnes ont déjà été choisies avec select().
 */
export function applySummaryQuery<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  alias: string,
  options: SummaryOptions,
  columns: readonly SearchColumn[],
  titleSql: string,
  recencyPath: string,
): void {
  if (options.ids) {
    if (options.ids.length === 0) qb.andWhere('1 = 0');
    else qb.andWhere(`${alias}.id IN (:...summaryIds)`, { summaryIds: [...options.ids] });
  }

  const q = options.q?.trim();
  if (q) {
    applyGlobalSearch(qb, columns, q);
    qb.addSelect(relevanceSql(titleSql), 'relevance').setParameters({
      grank: q,
      grankLike: escapeLike(q),
    });
    qb.orderBy('relevance', 'DESC').addOrderBy(recencyPath, 'DESC');
  } else {
    qb.orderBy(recencyPath, 'DESC');
  }
  qb.addOrderBy(`${alias}.id`, 'ASC').limit(options.limit);
}