// Attribue ou retire le statut de super-administrateur de la plateforme Tupleo.
// Seule façon de le faire : aucune route de l'API ne le permet.
//   npm run platform:admin -- grant <email>
//   npm run platform:admin -- revoke <email>
//   npm run platform:admin -- list
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/database/database.config.js';

const [command, email] = process.argv.slice(2);
if (
  !['grant', 'revoke', 'list'].includes(command ?? '') ||
  (command !== 'list' && !email)
) {
  console.error(
    'Usage : npm run platform:admin -- grant|revoke <email>  |  list',
  );
  process.exit(1);
}

const ds = new DataSource({
  ...buildDataSourceOptions(process.env),
  entities: [],
  migrations: [],
} as never);
await ds.initialize();
try {
  if (command === 'list') {
    const rows: { email: string; name: string }[] = await ds.query(
      'SELECT email, name FROM users WHERE is_platform_admin ORDER BY email',
    );
    console.log(
      rows.length
        ? rows.map((r) => `- ${r.name} <${r.email}>`).join('\n')
        : 'Aucun super-admin.',
    );
  } else {
    const result: [unknown[], number] = await ds.query(
      'UPDATE users SET is_platform_admin = $1 WHERE lower(email) = lower($2) RETURNING id',
      [command === 'grant', email],
    );
    if (!result[1]) {
      console.error('Aucun compte avec cette adresse.');
      process.exitCode = 1;
    } else {
      console.log(
        command === 'grant' ? 'Super-admin attribué.' : 'Super-admin retiré.',
      );
    }
  }
} finally {
  await ds.destroy();
}
