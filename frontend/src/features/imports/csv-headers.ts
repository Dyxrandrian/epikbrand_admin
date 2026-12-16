/**
 * En-têtes d'un CSV lus dans le navigateur, pour proposer les colonnes du mapping.
 * Même tolérance que le serveur : UTF-8 (avec ou sans BOM) ou Windows-1252, séparateur , ; ou tabulation.
 */
export async function readCsvHeaders(file: File): Promise<string[]> {
  const buffer = await file.slice(0, 64 * 1024).arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buffer);
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buffer);
  text = text.replace(/^﻿/, '');
  const line = firstRecord(text);
  const delimiter = detectDelimiter(line);
  return splitRecord(line, delimiter)
    .map((cell) => cell.trim())
    .filter(Boolean);
}

/** Première ligne logique (un champ entre guillemets peut contenir un saut de ligne). */
function firstRecord(text: string): string {
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') quoted = !quoted;
    else if ((char === '\n' || char === '\r') && !quoted) return text.slice(0, i);
  }
  return text;
}

function detectDelimiter(line: string): string {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char in counts) counts[char as keyof typeof counts] += 1;
  }
  return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ',') as string;
}

function splitRecord(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      cells.push(cell);
      cell = '';
    } else cell += char;
  }
  cells.push(cell);
  return cells;
}
