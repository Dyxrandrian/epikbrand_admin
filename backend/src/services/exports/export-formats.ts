import ExcelJS from 'exceljs';
import { localClock } from '../../jobs/job-time.js';

export type CellKind = 'text' | 'integer' | 'number' | 'money' | 'bool' | 'date' | 'datetime';
export type CellValue = string | number | boolean | Date | null | undefined;

export interface ExportColumn<T> {
  header: string;
  kind: CellKind;
  width?: number;
  value: (row: T) => CellValue;
}

export interface FormatOptions {
  timeZone: string;
  /** Séparateur de champs du CSV. */
  separator: ';' | ',';
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const XLSX_FORMATS: Record<CellKind, string | undefined> = {
  text: undefined,
  integer: '#,##0',
  number: '#,##0.00',
  money: '#,##0.00',
  bool: undefined,
  date: 'dd/mm/yyyy',
  datetime: 'dd/mm/yyyy hh:mm',
};

function toDate(value: CellValue): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' || value === '') return null;
  const parsed = new Date(DAY.test(value) ? `${value}T00:00:00.000Z` : value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Excel n'a pas de fuseau : on écrit l'heure locale de l'entreprise comme si elle était UTC. */
function wallClock(value: Date, timeZone: string): Date {
  const { date, time } = localClock(timeZone, value);
  return new Date(`${date}T${time}:00.000Z`);
}

// ---------- CSV ----------

const SAFE_SIGNED = /^[+-]?[\d\s().,:/-]*$/; // nombres, téléphones, dates

/** Une cellule texte ne doit pas pouvoir être interprétée comme une formule par un tableur. */
function neutralize(text: string): string {
  if (/^[=@\t\r]/.test(text)) return `'${text}`;
  if (/^[+-]/.test(text) && !SAFE_SIGNED.test(text)) return `'${text}`;
  return text;
}

function csvText(kind: CellKind, value: CellValue, options: FormatOptions): string {
  if (value === null || value === undefined || value === '') return '';

  switch (kind) {
    case 'bool':
      return value ? 'Oui' : 'Non';
    case 'integer':
    case 'number':
    case 'money': {
      const n = Number(value);
      if (!Number.isFinite(n)) return '';
      const text = kind === 'money' ? n.toFixed(2) : String(Math.round(n * 100) / 100);
      return options.separator === ';' ? text.replace('.', ',') : text;
    }
    case 'date': {
      if (typeof value === 'string' && DAY.test(value)) return value;
      const date = toDate(value);
      return date ? localClock(options.timeZone, date).date : '';
    }
    case 'datetime': {
      const date = toDate(value);
      if (!date) return '';
      const clock = localClock(options.timeZone, date);
      return `${clock.date} ${clock.time}`;
    }
    default:
      return neutralize(String(value));
  }
}

function csvField(text: string, separator: string): string {
  return /["\r\n]/.test(text) || text.includes(separator) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildCsv<T>(
  columns: readonly ExportColumn<T>[],
  rows: readonly T[],
  options: FormatOptions,
): Buffer {
  const lines = [columns.map((column) => csvField(column.header, options.separator)).join(options.separator)];
  for (const row of rows) {
    lines.push(
      columns
        .map((column) => csvField(csvText(column.kind, column.value(row), options), options.separator))
        .join(options.separator),
    );
  }
  // BOM : Excel reconnaît ainsi l'UTF-8 (accents)
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

// ---------- Excel ----------

function xlsxValue(kind: CellKind, value: CellValue, timeZone: string): string | number | Date | null {
  if (value === null || value === undefined || value === '') return null;

  switch (kind) {
    case 'bool':
      return value ? 'Oui' : 'Non';
    case 'integer':
    case 'number':
    case 'money': {
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    }
    case 'date': {
      if (typeof value === 'string' && DAY.test(value)) return new Date(`${value}T00:00:00.000Z`);
      const date = toDate(value);
      return date ? new Date(`${localClock(timeZone, date).date}T00:00:00.000Z`) : null;
    }
    case 'datetime': {
      const date = toDate(value);
      return date ? wallClock(date, timeZone) : null;
    }
    default:
      return String(value);
  }
}

export async function buildXlsx<T>(
  sheetName: string,
  author: string,
  columns: readonly ExportColumn<T>[],
  rows: readonly T[],
  options: FormatOptions,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = author;
  workbook.created = new Date();

  // Excel limite le nom d'une feuille à 31 caractères
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = columns.map((column, index) => ({
    header: column.header,
    key: `c${index}`,
    width: column.width ?? 18,
    style: XLSX_FORMATS[column.kind] ? { numFmt: XLSX_FORMATS[column.kind] } : {},
  }));

  for (const row of rows) {
    sheet.addRow(columns.map((column) => xlsxValue(column.kind, column.value(row), options.timeZone)));
  }

  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { vertical: 'middle' };
  header.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } } };
  });
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}