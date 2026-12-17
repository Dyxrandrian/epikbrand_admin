import { execSync } from 'node:child_process';

/** Remet l'entreprise des parcours à zéro avant chaque passage (base de test uniquement). */
export default function globalSetup() {
  execSync('npm --prefix ../backend run e2e:seed', { stdio: 'inherit' });
}
