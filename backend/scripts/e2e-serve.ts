// Démarre l'API pour les parcours E2E (voir e2e-env.ts). Exige un build : `npm run e2e:serve`.
import './e2e-env.js';

await import('../dist/main.js');
