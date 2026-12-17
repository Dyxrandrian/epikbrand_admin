import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Ajv, type ValidateFunction } from 'ajv';
import addFormatsModule from 'ajv-formats';
import { parse } from 'yaml';

/**
 * Vérifie qu'une réponse simulée respecte le contrat (../backend/docs/openapi.yaml) : la route,
 * la méthode et le statut doivent y être déclarés, et le corps doit valider son schéma.
 * Appelé par `mock()` à chaque simulation : une simulation qui s'écarte du contrat fait échouer
 * le test qui la déclare (F22).
 */

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
interface OpenApiDoc {
  paths: Record<string, Partial<Record<HttpMethod, { responses?: Record<string, Json> }>>>;
  components: Record<string, Record<string, Json>>;
}

// Les tests se lancent depuis frontend/ ; le contrat vit dans le dépôt, côté backend.
const CONTRACT_PATH = resolve(process.cwd(), '../backend/docs/openapi.yaml');
const doc = parse(readFileSync(CONTRACT_PATH, 'utf8')) as OpenApiDoc;

// ajv-formats est publié en CommonJS : selon le chargeur, la fonction est l'export ou son `default`.
const addFormats = ((addFormatsModule as unknown as { default?: unknown }).default ??
  addFormatsModule) as (ajv: Ajv) => Ajv;

/** OpenAPI 3.0 : `nullable`, `example`, `x-*`… ne sont pas du JSON Schema strict. */
const ajv = new Ajv({ strict: false, allErrors: true, discriminator: true });
addFormats(ajv);
ajv.addKeyword({ keyword: 'example' });

/** Les références locales (#/components/…) pointent vers le document chargé sous l'identifiant « api ». */
function rewriteRefs(node: Json): Json {
  if (Array.isArray(node)) return node.map(rewriteRefs);
  if (node && typeof node === 'object') {
    const out: Record<string, Json> = {};
    for (const [key, value] of Object.entries(node)) {
      out[key] =
        key === '$ref' && typeof value === 'string' && value.startsWith('#/')
          ? `api${value}`
          : rewriteRefs(value);
    }
    return out;
  }
  return node;
}

/** OpenAPI 3.0 `nullable: true` → JSON Schema `type: [T, 'null']` (et `null` admis dans un enum). */
function nullableToJsonSchema(node: Json): Json {
  if (Array.isArray(node)) return node.map(nullableToJsonSchema);
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, Json> = {};
  for (const [key, value] of Object.entries(node)) out[key] = nullableToJsonSchema(value);
  if (out.nullable === true) {
    delete out.nullable;
    if (typeof out.type === 'string') out.type = [out.type, 'null'];
    if (Array.isArray(out.enum) && !out.enum.includes(null)) out.enum = [...out.enum, null];
    if (!out.type && (out.$ref || out.allOf || out.oneOf || out.anyOf)) {
      return { anyOf: [{ type: 'null' }, out] };
    }
  }
  return out;
}

const normalize = (node: Json): Json => nullableToJsonSchema(rewriteRefs(node));

ajv.addSchema({ $id: 'api', components: normalize(doc.components as unknown as Json) } as never);

const deref = (node: Json): Json => {
  if (node && typeof node === 'object' && !Array.isArray(node) && typeof node.$ref === 'string') {
    const [, kind, name] = /^#\/components\/(\w+)\/(.+)$/.exec(node.$ref) ?? [];
    return (kind && name && doc.components[kind]?.[name]) ?? node;
  }
  return node;
};

const cache = new Map<string, ValidateFunction | null>();

export class ContractError extends Error {
  override readonly name = 'ContractError';
}

/** Statuts admis sans déclaration explicite : panne de passerelle ou serveur, que toute route peut produire. */
const UNIVERSAL_STATUSES = new Set([500, 502, 503, 504]);

/** Lève une ContractError si la réponse simulée n'est pas permise par le contrat. */
export function assertContract(
  method: HttpMethod,
  path: string,
  status: number,
  body: unknown,
): void {
  const operation = doc.paths[path]?.[method];
  const where = `${method.toUpperCase()} ${path} → ${status}`;
  if (!operation)
    throw new ContractError(`${method.toUpperCase()} ${path} n'existe pas dans openapi.yaml.`);

  const declared = operation.responses?.[String(status)];
  if (declared === undefined) {
    if (UNIVERSAL_STATUSES.has(status)) return;
    throw new ContractError(`${where} : statut non déclaré dans openapi.yaml.`);
  }

  const key = `${method} ${path} ${status}`;
  let validate = cache.get(key);
  if (validate === undefined) {
    const response = deref(declared) as { content?: Record<string, { schema?: Json }> } | null;
    const schema = response?.content?.['application/json']?.schema;
    validate = schema === undefined ? null : ajv.compile(normalize(schema) as object);
    cache.set(key, validate);
  }

  if (validate === null) {
    if (body !== undefined && body !== null) {
      throw new ContractError(`${where} : le contrat ne prévoit pas de corps JSON.`);
    }
    return;
  }
  if (!validate(body)) {
    const problems = (validate.errors ?? [])
      .slice(0, 5)
      .map((e) => `  ${e.instancePath || '(racine)'} ${e.message ?? ''}`)
      .join('\n');
    throw new ContractError(`${where} : corps non conforme au contrat.\n${problems}`);
  }
}

/** Toutes les opérations du contrat (pour les tests de couverture des simulations). */
export function contractOperations(): { method: HttpMethod; path: string }[] {
  return Object.entries(doc.paths).flatMap(([path, item]) =>
    (Object.keys(item) as HttpMethod[])
      .filter((m) => ['get', 'post', 'put', 'patch', 'delete'].includes(m))
      .map((method) => ({ method, path })),
  );
}
