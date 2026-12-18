# Déploiement de la démonstration (Neon, Render, Cloudflare Pages)

Hébergement gratuit, sans nom de domaine, pour montrer l'application. Ce n'est pas une installation de production (voir « Limites »).

```
Navigateur ──> Cloudflare Pages (frontend)
                 └─ /api/* ──> relais ──> Render (API) ──> Neon (PostgreSQL)
```

Le navigateur n'appelle que l'adresse Cloudflare. Le relais (`frontend/functions/api/[[path]].ts`) transmet à l'API : le cookie de session appartient ainsi au site lui-même, ce que Safari exige.

Dans ce guide, remplacez `tupleo-demo.pages.dev` et `tupleo-api.onrender.com` par vos adresses exactes.

## 1. Secrets à générer

Lancez deux fois cette commande, pour `JWT_ACCESS_SECRET` et `PROXY_SECRET` :

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Ces valeurs vont uniquement dans Render et Cloudflare, jamais dans Git.

## 2. Neon

Une base `tupleo`, dans la même région que Render (Francfort). Utilisez l'adresse **directe**, sans `-pooler`. La connexion chiffrée s'active toute seule pour les adresses `*.neon.tech`.

## 3. Render (API)

| Réglage | Valeur |
|---|---|
| Root Directory | `backend` |
| Branch | `preprod` |
| Build Command | `npm ci --include=dev && npm run build && npm run migration:run && npm run demo:seed` |
| Start Command | `node dist/main.js` |
| Health Check Path | `/api/v1/health` |

| Variable | Valeur |
|---|---|
| `NODE_VERSION` | `26` |
| `NODE_ENV` | `production` |
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` | connexion Neon (port `5432`) |
| `JWT_ACCESS_SECRET` | premier secret généré |
| `PROXY_SECRET` | second secret généré, **identique dans Cloudflare** |
| `CORS_ORIGINS` et `FRONTEND_URL` | `https://tupleo-demo.pages.dev` |
| `TRUST_PROXY` | `1` |
| `REFRESH_COOKIE_SECURE` | `true` |
| `REFRESH_COOKIE_SAMESITE` | `lax` |
| `STORAGE_DRIVER` | `local` |
| `MAIL_DRIVER` | `console` |
| `DEMO_SEED` | `true` |
| `DEMO_PASSWORD` | mot de passe des comptes de démonstration (12 caractères au moins) |

## 4. Cloudflare Pages (frontend)

| Réglage | Valeur |
|---|---|
| Production branch | `preprod` |
| Root directory | `frontend` |
| Build command | `npm run build` |
| Build output directory | `dist` |

Variables à saisir pour **Production et Preview** (les espaces d'entreprise utilisent Preview) :

| Variable | Valeur |
|---|---|
| `NODE_VERSION` | `26` |
| `VITE_API_URL` | `https://tupleo-demo.pages.dev/api/v1` (l'adresse **Cloudflare**, pas Render) |
| `VITE_PLATFORM_DOMAIN` | `tupleo-demo.pages.dev` |
| `API_ORIGIN` | `https://tupleo-api.onrender.com` (sans `/api/v1`) |
| `PROXY_SECRET` | la même valeur que dans Render |

Une variable modifiée ne s'applique qu'au déploiement suivant.

## 5. Espace d'une entreprise

Chaque branche Git a une adresse `<branche>.<projet>.pages.dev`. Une branche qui porte l'identifiant de l'entreprise sert donc d'espace :

```bash
git push origin preprod:epikbrand
```

L'espace est alors sur `https://epikbrand.tupleo-demo.pages.dev`. Relancez la commande après chaque mise à jour de `preprod`.

## Données de démonstration

`npm run demo:seed` crée l'entreprise EpikBrand (`epikbrand`) : équipe, clients, projets, factures, dépenses, congés et paie sur six mois. Toutes les personnes et sociétés sont inventées.

| Compte | Rôle |
|---|---|
| `admin@epikbrand.demo` | administrateur |
| `manager@epikbrand.demo` | manager |
| `collaborateur@epikbrand.demo` | collaborateur |

- Le mot de passe est celui de `DEMO_PASSWORD`, au moment de la création.
- Sans `DEMO_SEED=true`, le script ne fait rien. Si l'entreprise existe déjà, il ne modifie rien.
- `DEMO_SLUG` et `DEMO_COMPANY` permettent de créer une autre entreprise au déploiement suivant.

## Vérifier

1. `https://tupleo-api.onrender.com/api/v1/health/ready` : base et stockage à `ok`.
2. `https://tupleo-demo.pages.dev/api/v1/health` : `ok` aussi. Cette fois, la réponse passe par le relais.
3. Connexion sur l'espace, puis rechargement de la page : la session doit rester ouverte.

| Symptôme | Cause probable |
|---|---|
| `RELAY_NOT_CONFIGURED` | `API_ORIGIN` manque pour cet environnement (Production ou Preview), ou le site n'a pas été redéployé |
| `RELAY_LOOP` | `API_ORIGIN` contient l'adresse Cloudflare au lieu de celle de Render |
| « Connexion au serveur perdue » au premier accès | l'API se réveille : patientez une minute |
| « Espace introuvable » | aucune entreprise ne porte le nom de la branche |
| « Trop de tentatives » pour tout le monde | `PROXY_SECRET` différent entre Render et Cloudflare |

## Limites de l'offre gratuite

- L'API s'endort après 15 minutes sans visite et met environ une minute à se réveiller.
- Les fichiers envoyés (logos, justificatifs) sont perdus à chaque redémarrage de l'API.
- Les e-mails ne partent pas : invitations et mots de passe oubliés ne fonctionnent pas.
- Les tâches planifiées ne tournent que si l'API est réveillée.

## Passer sur un vrai domaine

Remplacez les adresses dans les variables, ajoutez le domaine au projet Cloudflare, puis redéployez. Retirez aussi `X-Robots-Tag: noindex` de `frontend/public/_headers` si le site doit apparaître dans les moteurs de recherche.
