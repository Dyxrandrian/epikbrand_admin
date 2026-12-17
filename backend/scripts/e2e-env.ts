// Environnement des parcours de bout en bout (Playwright) : une instance de l'API dédiée,
// sur la base de TEST, jamais sur la base de développement.
//   - en local : DB_NAME_TEST (fichier .env) remplace DB_NAME ;
//   - en CI : E2E_DATABASE_READY=1 et DB_* fournis par le service PostgreSQL éphémère.
import 'dotenv/config';

export const E2E = {
  apiPort: Number(process.env.E2E_API_PORT ?? 3100),
  appOrigin: process.env.E2E_APP_ORIGIN ?? 'http://localhost:5174',
  companySlug: 'tc-e2e',
  companyName: '[TEST] Parcours E2E',
  adminName: 'Admin E2E',
  // Compte jetable d'une base de test, recréé à chaque passage : pas un secret.
  adminEmail: process.env.E2E_EMAIL ?? 'e2e.admin@tupleo.test',
  adminPassword: process.env.E2E_PASSWORD ?? 'E2e-Tupleo-2026!',
  // Même mot de passe que l'administrateur.
  collaboratorName: 'Collab E2E',
  collaboratorEmail: process.env.E2E_COLLAB_EMAIL ?? 'e2e.collab@tupleo.test',
};

if (process.env.E2E_DATABASE_READY !== '1') {
  if (!process.env.DB_NAME_TEST) {
    throw new Error(
      'DB_NAME_TEST manquant : les parcours E2E ne tournent jamais sur la base de développement.',
    );
  }
  process.env.DB_NAME = process.env.DB_NAME_TEST;
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: String(E2E.apiPort),
  CORS_ORIGINS: E2E.appOrigin,
  FRONTEND_URL: E2E.appOrigin,
  STORAGE_DRIVER: 'local',
  STORAGE_LOCAL_DIR: process.env.E2E_STORAGE_DIR ?? './storage-e2e',
  MAIL_DRIVER: 'console',
  // Limite globale relevée : les parcours enchaînent beaucoup d'écrans. Les limites propres
  // aux routes (connexion : 10 par minute et par IP) restent celles de la production.
  RATE_LIMIT_IP_PER_MINUTE: '5000',
  RATE_LIMIT_USER_PER_MINUTE: '5000',
});
