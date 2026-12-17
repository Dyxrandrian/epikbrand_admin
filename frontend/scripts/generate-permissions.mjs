// Génère src/api/permissions.generated.ts depuis les `x-roles` de openapi.yaml (règle R17).
// Usage : node scripts/generate-permissions.mjs [chemin/vers/openapi.yaml]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';

const root = resolve(import.meta.dirname, '..');
const source = resolve(root, process.argv[2] ?? '../backend/docs/openapi.yaml');
const target = resolve(root, 'src/api/permissions.generated.ts');

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const spec = parse(readFileSync(source, 'utf8'));

const entries = [];
const platform = [];
const roles = new Set();
for (const [path, item] of Object.entries(spec.paths ?? {})) {
  for (const method of METHODS) {
    const operation = item?.[method];
    if (!operation) continue;
    const allowed = Array.isArray(operation['x-roles']) ? operation['x-roles'].map(String) : [];
    allowed.forEach((role) => roles.add(role));
    entries.push([`${method.toUpperCase()} ${path}`, allowed]);
    // Console du super-admin : aucun rôle d'entreprise, réservé au drapeau is_platform_admin.
    if (operation['x-platform'] === true) platform.push(`${method.toUpperCase()} ${path}`);
  }
}
entries.sort(([a], [b]) => a.localeCompare(b));
platform.sort((a, b) => a.localeCompare(b));

const lines = [
  '// Fichier généré par scripts/generate-permissions.mjs depuis openapi.yaml : ne pas modifier à la main.',
  '// Régénérer avec `npm run api:types` à chaque évolution de l’API (R5, R17).',
  '',
  `export const ROLES = ${JSON.stringify([...roles].sort())} as const;`,
  '',
  'export const OPERATION_ROLES = {',
  ...entries.map(([key, allowed]) => `  ${JSON.stringify(key)}: ${JSON.stringify(allowed)},`),
  '} as const;',
  '',
  '/** Opérations du super-administrateur de la plateforme (`x-platform`), hors rôles d’entreprise. */',
  `export const PLATFORM_OPERATIONS = ${JSON.stringify(platform)} as const;`,
  '',
];
writeFileSync(target, lines.join('\n'));
console.log(
  `${entries.length} opérations (${platform.length} plateforme), rôles : ${[...roles].sort().join(', ')} → ${target}`,
);
