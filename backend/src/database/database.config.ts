import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataSourceOptions, getMetadataArgsStorage } from 'typeorm';
import * as entities from '../entities/index.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';

const currentDir = dirname(fileURLToPath(import.meta.url));

/**
 * Connexion de l'API en marche : les classes d'entités sont importées directement (aucun chargement
 * de fichiers par motif, qui échoue hors de Node « pur » : tests, bundler) et les migrations n'y
 * sont pas chargées, l'API ne les exécute jamais (voir `npm run migration:run`).
 */
export function buildAppDataSourceOptions(env: NodeJS.ProcessEnv): DataSourceOptions {
  const tables = getMetadataArgsStorage().tables;
  const entityClasses = (Object.values(entities) as unknown[]).filter(
    (value): value is EntityTarget =>
      typeof value === 'function' && tables.some((table) => table.target === value),
  );
  return { ...buildDataSourceOptions(env), entities: entityClasses, migrations: [] };
}

type EntityTarget = abstract new (...args: never[]) => unknown;

/**
 * Connexion chiffrée, certificat vérifié. DB_SSL=true/false tranche ; sans réglage, elle est activée
 * pour Neon, qui refuse toute connexion en clair.
 */
export function databaseSsl(env: NodeJS.ProcessEnv): false | { rejectUnauthorized: true } {
  const setting = env.DB_SSL?.trim().toLowerCase();
  const enabled = setting ? setting === 'true' : /\.neon\.tech$/i.test(env.DB_HOST?.trim() ?? '');
  return enabled ? { rejectUnauthorized: true } : false;
}

/** Options de la ligne de commande TypeORM (migrations) : entités et migrations trouvées sur disque. */
export function buildDataSourceOptions(env: NodeJS.ProcessEnv): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: databaseSsl(env),
    entities: [join(currentDir, '..', 'entities', '**', '*.entity.{ts,js}')],
    migrations: [join(currentDir, 'migration', '*.{ts,js}')],
    namingStrategy: new SnakeNamingStrategy(),
    synchronize: false,
    logging: env.DB_LOGGING === 'true',
  };
}