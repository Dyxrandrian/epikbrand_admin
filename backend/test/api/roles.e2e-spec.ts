import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness, type Role } from './harness.js';

/**
 * Matrice des droits tirée du contrat : pour CHAQUE route, un rôle absent de ses `x-roles` reçoit
 * 403, et une route réservée au super-administrateur (`x-platform`) refuse les autres. Sans
 * jeton, toute route protégée répond 401. Les gardes passent avant la validation et le
 * traitement : ces appels n'écrivent rien.
 */

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
interface Operation {
  method: Method;
  path: string;
  roles: Role[] | null;
  platform: boolean;
  isPublic: boolean;
  params: { name: string; in: string; schema?: { format?: string; enum?: string[]; type?: string } }[];
}

const contract = parse(readFileSync(join(process.cwd(), 'docs', 'openapi.yaml'), 'utf8')) as {
  paths: Record<string, Record<string, Record<string, unknown>>>;
  components: { parameters?: Record<string, Operation['params'][number]> };
};

const resolveParam = (param: Record<string, unknown>) => {
  const ref = param.$ref as string | undefined;
  return ref ? contract.components.parameters?.[ref.split('/').pop() ?? ''] : param;
};

const operations: Operation[] = Object.entries(contract.paths).flatMap(([path, item]) =>
  (['get', 'post', 'put', 'patch', 'delete'] as const)
    .filter((method) => item[method])
    .map((method) => {
      const op = item[method];
      const shared = (item.parameters as unknown as Record<string, unknown>[] | undefined) ?? [];
      const own = (op.parameters as Record<string, unknown>[] | undefined) ?? [];
      return {
        method,
        path,
        roles: (op['x-roles'] as Role[] | undefined) ?? null,
        platform: op['x-platform'] === true,
        isPublic: Array.isArray(op.security) && (op.security as unknown[]).length === 0,
        params: [...shared, ...own].map(resolveParam).filter(Boolean) as Operation['params'],
      };
    }),
);

/** Chemin concret : un UUID aléatoire pour les identifiants, la première valeur permise ailleurs. */
function concrete(op: Operation): string {
  return op.path.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const schema = op.params.find((p) => p.in === 'path' && p.name === name)?.schema;
    if (schema?.enum?.length) return encodeURIComponent(schema.enum[0]);
    if (schema?.format === 'uuid' || /id$/i.test(name)) return randomUUID();
    return 'test';
  });
}

function call(h: Harness, op: Operation, as?: Parameters<Harness['http']>[0]) {
  const client = h.http(as);
  const path = concrete(op);
  return op.method === 'get' || op.method === 'delete'
    ? client[op.method](path)
    : client[op.method](path, {});
}

const ROLES: Role[] = ['admin', 'manager', 'collaborator'];

describe('droits par rôle, pour toutes les routes du contrat', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness('roles');
  });
  afterAll(() => h.close());

  it('le contrat décrit bien les routes', () => {
    expect(operations.length).toBeGreaterThan(200);
    const undocumented = operations.filter((op) => !op.isPublic && !op.platform && !op.roles);
    expect(undocumented.map((op) => `${op.method.toUpperCase()} ${op.path}`)).toEqual([]);
  });

  const denied = operations.flatMap((op) =>
    op.isPublic
      ? []
      : ROLES.filter((role) => op.platform || !op.roles?.includes(role)).map((role) => ({ op, role })),
  );

  it.each(denied.map(({ op, role }) => [`${op.method.toUpperCase()} ${op.path}`, role, op] as const))(
    '%s refusé à %s',
    async (_name, role, op) => {
      const response = await call(h, op, h.a.users[role]);
      expect(response.status, JSON.stringify(response.body)).toBe(403);
    },
  );

  const secured = operations.filter((op) => !op.isPublic);
  it.each(secured.map((op) => [`${op.method.toUpperCase()} ${op.path}`, op] as const))(
    '%s exige une session',
    async (_name, op) => {
      const response = await call(h, op);
      expect(response.status, JSON.stringify(response.body)).toBe(401);
    },
  );
});
