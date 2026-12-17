# Tests et intégration continue (F22)

## Ce qui est testé

| Niveau | Outil | Où | Ce que ça couvre |
|---|---|---|---|
| Unitaire | Vitest | `frontend/src/**/*.test.ts` | Calculs en centimes (factures, dépenses), décompte des congés, erreurs API, droits (R17), redirections sûres, couleurs de marque, transport (renouvellement de session, perte de connexion) |
| Composants | Vitest + Testing Library + MSW | `frontend/src/**/*.test.tsx` | Connexion, confirmation d'action (R34), état d'erreur (R29), bandeau de connexion, premiers pas |
| Contrat | `src/testing/contract.ts` | toutes les simulations | Chaque réponse simulée avec `mock()` est vérifiée contre `backend/docs/openapi.yaml` : route, méthode et statut déclarés, corps conforme au schéma. Le chemin est aussi vérifié à la compilation. |
| Bout en bout | Playwright | `frontend/e2e/` | Parcours critiques (R39) : connexion, facture (création, émission, paiement), dépense avec justificatif, congé (demande, approbation), import CSV |
| Backend, unitaire | Vitest | `backend/src/**/*.spec.ts` | Calculs d'argent (factures, dépenses, paie), congés, imports, audit, santé |
| Backend, API | Vitest + supertest | `backend/test/api/*.e2e-spec.ts` | L'API complète sur la base de test : droits par rôle sur **toutes** les routes (tirés des `x-roles` du contrat), isolation entre entreprises, sessions (rotation, rejeu, suspension, espaces), factures (numérotation, paiements simultanés, idempotence), paie (montants, accès aux bulletins) |

Une requête API sans simulation fait échouer le test de composant qui l'a déclenchée.

## Lancer en local

Depuis `frontend/` :

```bash
npm test            # tests unitaires et de composants
npm run test:watch  # en continu pendant le développement
npm run test:cov    # avec la couverture
npm run check       # toute la chaîne : types, lint, format, tests, build, poids
npm run e2e         # parcours de bout en bout
```

Sous Windows, lancez `npm test` depuis PowerShell ou l'invite de commandes. Git Bash donne un chemin `c:\…` en minuscule, et Vitest échoue alors avec « failed to find the runner ».

### Tests d'API

Depuis `backend/` : `npm run test:e2e` (environ 2 minutes). Ils démarrent l'API en mémoire, avec la même configuration que la production (`src/app.setup.ts`), sur la **base de test**. Chaque fichier crée ses propres entreprises (`tc-api-*`) puis les supprime.

### Parcours de bout en bout

Ils tournent sur la **base de test** (`DB_NAME_TEST` dans `backend/.env`), jamais sur la base de développement :

- `npm run e2e` remet d'abord à zéro l'entreprise `tc-e2e` (`backend: npm run e2e:seed`), qui contient un administrateur, un collaborateur et un client ;
- il démarre ensuite l'API sur le port **3100** (`backend: npm run e2e:serve`) et l'application sur le port **5174** ;
- s'ils sont déjà lancés, ils sont réutilisés ;
- en local, le Chrome installé est utilisé, donc aucun téléchargement n'est nécessaire.

En cas d'échec, Playwright enregistre une capture, une trace et l'arbre d'accessibilité dans `frontend/test-results/`. Pour rejouer une trace : `npx playwright show-trace <trace.zip>`.

## Intégration continue

`.github/workflows/ci.yml`, à chaque push sur `main` ou `preprod` et à chaque pull request :

1. **Backend** : types, lint, tests, build ;
2. **Frontend** : types, lint, format, tests, build, budget de poids ;
3. **API et parcours** : PostgreSQL éphémère, migrations, tests d'API, puis Playwright. Le rapport est conservé 7 jours en cas d'échec.
