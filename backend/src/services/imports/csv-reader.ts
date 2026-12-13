import { parse } from 'csv-parse/sync';
import { BusinessRuleException, ErrorCode } from '../../exceptions/index.js';
import { clean, normalize } from './import-values.js';

const MAX_COLUMNS = 100;
const MAX_CELL = 20_000;

export interface ParsedCsv {
  headers: string[];
  /** Lignes de données (l'en-tête n'y figure pas). La ligne n du fichier est l'index + 2. */
  records: string[][];
  delimiter: string;
}

const invalid = (message: string): BusinessRuleException =>
  new BusinessRuleException(message, ErrorCode.IMPORT_INVALID_FILE);

function decode(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    // CSV enregistré par Excel (Windows) : pas de l'UTF-8 valide
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts = [';', '\t', ','].map((delimiter) => ({
    delimiter,
    count: firstLine.split(delimiter).length - 1,
  }));
  counts.sort((a, b) => b.count - a.count);
  return counts[0].count > 0 ? counts[0].delimiter : ',';
}

export function readCsv(buffer: Buffer, maxRows: number): ParsedCsv {
  if (buffer.length === 0) throw invalid('Le fichier est vide.');
  if (buffer.subarray(0, 2).toString('latin1') === 'PK') {
    throw invalid("Ce fichier est un classeur Excel ou une archive : enregistrez-le au format CSV (UTF-8) avant de l'envoyer.");
  }
  if (buffer.includes(0)) throw invalid("Ce fichier n'est pas un fichier texte CSV.");

  const text = decode(buffer).replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);

  let table: string[][];
  try {
    table = parse(text, {
      delimiter,
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: true,
      max_record_size: 2_000_000,
    }) as string[][];
  } catch (error) {
    throw invalid(`Fichier CSV illisible : ${(error as Error).message}`);
  }

  if (table.length === 0) throw invalid('Le fichier est vide.');
  const headers = table[0].map((header, index) => clean(header) || `colonne ${index + 1}`);
  if (headers.length > MAX_COLUMNS) throw invalid(`Trop de colonnes (${MAX_COLUMNS} au maximum).`);

  const records = table
    .slice(1)
    .map((row) => headers.map((_, index) => (row[index] ?? '').slice(0, MAX_CELL)))
    .filter((row) => row.some((cell) => clean(cell) !== ''));

  if (records.length === 0) throw invalid('Le fichier ne contient aucune ligne de données.');
  if (records.length > maxRows) {
    throw new BusinessRuleException(
      `Ce fichier contient ${records.length} lignes, pour un maximum de ${maxRows} par import : découpez-le.`,
      ErrorCode.IMPORT_TOO_MANY_ROWS,
      { rows: records.length, max_rows: maxRows },
    );
  }
  return { headers, records, delimiter };
}

/** Retire les marques invisibles qui accompagnent les emojis (« 🛠️ ») pour comparer des en-têtes. */
const strip = (header: string): string => header.replace(/[\uFE0E\uFE0F\u200D]/g, '').trim();

/** Première colonne qui correspond à l'un de ces noms (accents, casse et emojis ignorés). */
export function findHeader(headers: readonly string[], aliases: readonly string[]): string | null {
  for (const alias of aliases) {
    const wanted = normalize(alias);
    if (!wanted) continue;
    const hit = headers.find((header) => normalize(header) === wanted);
    if (hit) return hit;
  }
  return null;
}

/** Une ligne du fichier, interrogeable par nom de colonne. */
export class RawRecord {
  private readonly columns: Array<{ header: string; exact: string; normalized: string; value: string }>;

  constructor(headers: readonly string[], cells: readonly string[]) {
    this.columns = headers.map((header, index) => ({
      header,
      exact: strip(header),
      normalized: normalize(header),
      value: clean(cells[index]),
    }));
  }

  /** Valeur de la colonne désignée par son en-tête exact (mapping manuel). */
  byHeader(header: string): string {
    return this.columns.find((column) => column.header === header)?.value ?? '';
  }

  /**
   * Première valeur non vide parmi ces noms. Deux colonnes dont le nom ne diffère que par les
   * accents ou la ponctuation (« date de livraison » et « date de livraison : ») sont toutes deux lues.
   */
  get(...aliases: string[]): string {
    for (const alias of aliases) {
      const wanted = normalize(alias);
      if (!wanted) continue;
      const hit = this.columns.find((column) => column.normalized === wanted && column.value !== '');
      if (hit) return hit.value;
    }
    return '';
  }

  /** Comme get, mais sur le nom exact de la colonne (emojis conservés) : « 🛠 Tâches » ≠ « Tâches ». */
  getExact(...headers: string[]): string {
    for (const header of headers) {
      const wanted = strip(header);
      const hit = this.columns.find((column) => column.exact === wanted && column.value !== '');
      if (hit) return hit.value;
    }
    return '';
  }
}