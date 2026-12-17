// Démarre l'API pour les parcours E2E (voir e2e-env.ts). Exige un build : `npm run e2e:serve`.
import './e2e-env.js';

// Chemin calculé : le build (dist/) n'existe pas encore quand la CI vérifie les types.
const entry = new URL('../dist/main.js', import.meta.url).href;
await import(entry);
