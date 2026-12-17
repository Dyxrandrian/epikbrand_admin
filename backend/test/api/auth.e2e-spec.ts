import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API, data, errorCode, PASSWORD, startHarness, type Harness, type SeededUser } from './harness.js';

/**
 * Sessions : connexion, rotation du jeton de rafraîchissement, détection de rejeu, déconnexion,
 * comptes désactivés, entreprises suspendues, espaces (sous-domaines).
 * Connexion limitée à 10 par minute et par IP : ce fichier en fait 7.
 */
describe('authentification', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness('auth');
  });
  afterAll(() => h.close());

  const server = () => h.app.getHttpServer();

  function login(user: SeededUser, password = PASSWORD, workspace?: string) {
    const req = request(server()).post(`${API}/auth/login`);
    if (workspace) req.set('X-Workspace', workspace);
    return req.send({ email: user.email, password });
  }

  /** « nom=valeur » du cookie de rafraîchissement posé par la réponse. */
  function refreshCookie(response: request.Response): string {
    const header = response.headers['set-cookie'] as unknown as string[] | undefined;
    const cookie = header?.find((c) => c.startsWith('epikbrand_rt'));
    if (!cookie) throw new Error('Aucun cookie de rafraîchissement.');
    return cookie.split(';')[0];
  }

  const refresh = (cookie: string) =>
    request(server()).post(`${API}/auth/refresh`).set('Cookie', cookie);

  it('ouvre une session : jeton d’accès en réponse, jeton de rafraîchissement en cookie httpOnly', async () => {
    const response = await login(h.a.users.admin).expect(200);
    const tokens = data<{ access_token: string; token_type: string; refresh_token?: string }>(response);
    expect(tokens.token_type).toBe('Bearer');
    expect(tokens.refresh_token).toBeUndefined(); // jamais dans le corps (R10)

    const cookie = (response.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('epikbrand_rt'));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/i);

    await request(server())
      .get(`${API}/me`)
      .set('Authorization', `Bearer ${tokens.access_token}`)
      .expect(200);
  });

  it('refuse un mauvais mot de passe, sans dire si le compte existe', async () => {
    const response = await login(h.a.users.admin, 'mauvais-mot-de-passe');
    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('INVALID_CREDENTIALS');
  });

  it('fait tourner le jeton de rafraîchissement et coupe la session en cas de rejeu', async () => {
    const first = refreshCookie(await login(h.a.users.manager).expect(200));

    const rotated = await refresh(first).expect(200);
    const second = refreshCookie(rotated);
    expect(second).not.toBe(first);

    // Rejeu de l'ancien cookie : vol présumé, toute la session est révoquée…
    expect((await refresh(first)).status).toBe(401);
    // … y compris le cookie légitime le plus récent.
    expect((await refresh(second)).status).toBe(401);
  });

  it('la déconnexion révoque la session', async () => {
    const cookie = refreshCookie(await login(h.a.users.collaborator).expect(200));
    await request(server()).post(`${API}/auth/logout`).set('Cookie', cookie).expect(204);
    expect((await refresh(cookie)).status).toBe(401);
  });

  it('un compte désactivé perd l’accès immédiatement, jeton déjà émis compris', async () => {
    const user = h.b.users.collaborator;
    await h.http(user).get('/me').expect(200);
    await h.ds.query('UPDATE users SET is_active = false WHERE id = $1', [user.id]);
    try {
      expect((await h.http(user).get('/me')).status).toBe(401);
      const response = await login(user);
      expect(response.status).toBe(403);
      expect(errorCode(response)).toBe('ACCOUNT_DISABLED');
    } finally {
      await h.ds.query('UPDATE users SET is_active = true WHERE id = $1', [user.id]);
    }
  });

  it('une entreprise suspendue perd l’accès', async () => {
    const user = h.b.users.manager;
    await h.ds.query(`UPDATE companies SET status = 'suspended' WHERE id = $1`, [h.b.id]);
    try {
      // Le jeton en cours est refusé (la session se termine côté application).
      const me = await h.http(user).get('/me');
      expect(me.status).toBe(401);
      expect(errorCode(me)).toBe('COMPANY_SUSPENDED');
      const response = await login(user);
      expect(response.status).toBe(403);
      expect(errorCode(response)).toBe('COMPANY_SUSPENDED');
    } finally {
      await h.ds.query(`UPDATE companies SET status = 'active' WHERE id = $1`, [h.b.id]);
    }
  });

  it('un espace (sous-domaine) n’accepte que ses membres', async () => {
    // Connexion de B sur l'espace de A : refusée comme des identifiants faux.
    const response = await login(h.b.users.admin, PASSWORD, h.a.slug);
    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('INVALID_CREDENTIALS');

    // Jeton de B présenté sur l'espace de A.
    const mismatch = await h.http(h.b.users.admin).get('/me').set('X-Workspace', h.a.slug);
    expect(mismatch.status).toBe(401);
    expect(errorCode(mismatch)).toBe('WORKSPACE_MISMATCH');

    // Sur son propre espace, tout va bien.
    await h.http(h.b.users.admin).get('/me').set('X-Workspace', h.b.slug).expect(200);
  });

  it('un jeton forgé ou altéré est refusé', async () => {
    const [header, payload] = h.a.users.admin.token.split('.');
    const forged = `${header}.${payload}.signature-inventee`;
    const response = await request(server()).get(`${API}/me`).set('Authorization', `Bearer ${forged}`);
    expect(response.status).toBe(401);
  });
});
