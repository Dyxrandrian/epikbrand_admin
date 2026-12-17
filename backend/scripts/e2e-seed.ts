// Remet à zéro l'entreprise des parcours E2E sur la base de test : entreprise, administrateur
// (mot de passe connu), données par défaut et un client. Rejouable à volonté.
import { E2E } from './e2e-env.js';
import { hash, argon2id } from 'argon2';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/database/database.config.js';
import { seedCompanyDefaults } from '../src/database/seeds/company-defaults.js';

const ds = new DataSource({
  ...buildDataSourceOptions(process.env),
  entities: [],
  migrations: [],
} as never);
await ds.initialize();
try {
  await ds.transaction(async (manager) => {
    await manager.query('DELETE FROM companies WHERE slug = $1', [
      E2E.companySlug,
    ]);
    await manager.query(
      'DELETE FROM users WHERE lower(email) IN (lower($1), lower($2))',
      [E2E.adminEmail, E2E.collaboratorEmail],
    );

    const [company] = await manager.query(
      'INSERT INTO companies (name, slug) VALUES ($1, $2) RETURNING id',
      [E2E.companyName, E2E.companySlug],
    );
    const passwordHash = await hash(E2E.adminPassword, {
      type: argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    const [admin] = await manager.query(
      `INSERT INTO users (company_id, name, email, password_hash, role, is_active, is_verified)
       VALUES ($1, $2, $3, $4, 'admin', true, true) RETURNING id`,
      [company.id, E2E.adminName, E2E.adminEmail, passwordHash],
    );
    // Un collaborateur : ses demandes (congé…) sont décidées par l'administrateur.
    const [collaborator] = await manager.query(
      `INSERT INTO users (company_id, name, email, password_hash, role, is_active, is_verified)
       VALUES ($1, $2, $3, $4, 'collaborator', true, true) RETURNING id`,
      [company.id, E2E.collaboratorName, E2E.collaboratorEmail, passwordHash],
    );
    await manager.query(
      'INSERT INTO user_preferences (user_id) VALUES ($1), ($2)',
      [admin.id, collaborator.id],
    );
    await seedCompanyDefaults(manager as never, company.id);
    await manager.query(
      `INSERT INTO clients (company_id, company_name, contact_name, email, version)
       VALUES ($1, 'Client E2E', 'Rova Andria', 'client.e2e@tupleo.test', 1)`,
      [company.id],
    );
  });
  console.log(`Entreprise ${E2E.companySlug} prête (${E2E.adminEmail}).`);
} finally {
  await ds.destroy();
}
