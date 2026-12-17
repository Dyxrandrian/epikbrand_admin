import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { argon2id, hash } from 'argon2';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { seedCompanyDefaults } from '../../src/database/seeds/company-defaults.js';
import { AccessTokenService } from '../../src/security/access-token.service.js';

export const API = '/api/v1';
/** Mot de passe des comptes de test (base de test, recréés à chaque passage) : pas un secret. */
export const PASSWORD = 'Api-Tests-Tupleo-2026!';

export type Role = 'admin' | 'manager' | 'collaborator';

export interface SeededUser {
  id: string;
  email: string;
  role: Role;
  companyId: string;
  token: string;
}

export interface SeededCompany {
  id: string;
  slug: string;
  users: Record<Role, SeededUser>;
}

export interface Harness {
  app: NestExpressApplication;
  ds: DataSource;
  a: SeededCompany;
  b: SeededCompany;
  /** Requête HTTP authentifiée (ou anonyme sans `as`). */
  http: (as?: SeededUser) => {
    get: (path: string) => request.Test;
    post: (path: string, body?: object) => request.Test;
    put: (path: string, body?: object) => request.Test;
    patch: (path: string, body?: object) => request.Test;
    delete: (path: string) => request.Test;
  };
  close: () => Promise<void>;
}

const ROLES: Role[] = ['admin', 'manager', 'collaborator'];

/**
 * Démarre l'API complète (même configuration que main.ts) et crée deux entreprises de test, A et B,
 * avec un administrateur, un manager et un collaborateur chacune. `tag` sépare les fichiers de test.
 */
export async function startHarness(tag: string): Promise<Harness> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  configureApp(app);
  await app.init();

  const ds = app.get(DataSource);
  const tokens = app.get(AccessTokenService);
  await cleanup(ds, tag);

  const passwordHash = await hash(PASSWORD, { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const company = async (letter: 'a' | 'b'): Promise<SeededCompany> => {
    const slug = `tc-api-${tag}-${letter}`;
    const [row] = (await ds.query('INSERT INTO companies (name, slug) VALUES ($1, $2) RETURNING id', [
      `[TEST API] ${tag} ${letter.toUpperCase()}`,
      slug,
    ])) as { id: string }[];
    await ds.transaction((manager) => seedCompanyDefaults(manager, row.id));
    const users = {} as Record<Role, SeededUser>;
    for (const role of ROLES) {
      const email = `api.${tag}.${letter}.${role}@tupleo.test`;
      const [user] = (await ds.query(
        `INSERT INTO users (company_id, name, email, password_hash, role, is_active, is_verified)
         VALUES ($1, $2, $3, $4, $5, true, true) RETURNING id`,
        [row.id, `${role} ${letter.toUpperCase()}`, email, passwordHash, role],
      )) as { id: string }[];
      await ds.query('INSERT INTO user_preferences (user_id) VALUES ($1)', [user.id]);
      users[role] = { id: user.id, email, role, companyId: row.id, token: await tokens.sign(user.id, row.id) };
    }
    return { id: row.id, slug, users };
  };
  const a = await company('a');
  const b = await company('b');

  const server = app.getHttpServer();
  const http = (as?: SeededUser) => {
    const auth = (test: request.Test) => (as ? test.set('Authorization', `Bearer ${as.token}`) : test);
    return {
      get: (path: string) => auth(request(server).get(API + path)),
      post: (path: string, body: object = {}) => auth(request(server).post(API + path)).send(body),
      put: (path: string, body: object = {}) => auth(request(server).put(API + path)).send(body),
      patch: (path: string, body: object = {}) => auth(request(server).patch(API + path)).send(body),
      delete: (path: string) => auth(request(server).delete(API + path)),
    };
  };

  return {
    app,
    ds,
    a,
    b,
    http,
    close: async () => {
      await cleanup(ds, tag);
      await app.close();
    },
  };
}

/** Supprime les entreprises de ce fichier de test (cascade : utilisateurs, documents…). */
async function cleanup(ds: DataSource, tag: string): Promise<void> {
  await ds.query(`DELETE FROM companies WHERE slug LIKE $1`, [`tc-api-${tag}-%`]);
  await ds.query(`DELETE FROM users WHERE email LIKE $1`, [`api.${tag}.%@tupleo.test`]);
}

/** Corps `data` d'une réponse réussie (enveloppe de l'API). */
export const data = <T = Record<string, unknown>>(response: request.Response): T =>
  (response.body as { data: T }).data;

/** Code d'erreur stable d'une réponse en échec. */
export const errorCode = (response: request.Response): string | undefined =>
  (response.body as { error?: { code?: string } }).error?.code;
