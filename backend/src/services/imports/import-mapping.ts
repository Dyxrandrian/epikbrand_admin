import { findHeader } from './csv-reader.js';
import type { FieldSpec, PresetSpec } from './import-types.js';
import { normalize } from './import-values.js';

export interface MappingReport {
  /** Pour chaque champ : la ou les colonnes lues (« (composé) » si calculé à partir de plusieurs). */
  detected: Record<string, string | null>;
  unmapped: string[];
}

export function detectMapping(
  headers: readonly string[],
  fields: readonly FieldSpec[],
  preset: PresetSpec | undefined,
  manual: Readonly<Record<string, string>>,
): MappingReport {
  const detected: Record<string, string | null> = {};
  const used = new Set<string>();

  for (const field of fields) {
    if (manual[field.name]) {
      detected[field.name] = manual[field.name];
      used.add(normalize(manual[field.name]));
      continue;
    }
    const aliases = preset?.aliases?.[field.name] ?? field.aliases;
    const hits = [...new Set(aliases.map((alias) => findHeader(headers, [alias])).filter((h): h is string => !!h))];
    hits.forEach((hit) => used.add(normalize(hit)));

    if (hits.length > 0) detected[field.name] = hits.join(' / ');
    else detected[field.name] = preset?.composedFields?.includes(field.name) ? '(composé)' : null;
  }

  for (const header of preset?.usedHeaders ?? []) used.add(normalize(header));
  return { detected, unmapped: headers.filter((header) => !used.has(normalize(header))) };
}