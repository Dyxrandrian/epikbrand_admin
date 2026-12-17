# Page de statut — mise en production avec Instatus

La page de statut est hébergée par Instatus, hors de l'application : elle reste consultable quand
l'API, le front ou la base de données sont en panne, et sans connexion. Seul le titulaire du
compte Instatus (le super-admin) publie incidents et maintenances.

## Ce que l'application fournit déjà

| Élément | Rôle |
|---|---|
| `GET /api/v1/health/ready` | Sonde principale : vérifie la base de données **et** le stockage des fichiers. 200 si tout répond, **503** sinon. |
| `GET /api/v1/health/ready/database` | Base de données seule (pour un composant distinct). |
| `GET /api/v1/health/ready/storage` | Stockage des fichiers seul (disque local ou R2). |
| `GET /api/v1/health` | Vivacité seulement (le processus répond). Ne pas l'utiliser pour la page de statut : il répond « ok » même base de données en panne. |
| Lien « État du service » | Page de connexion, menu du compte, page d'erreur, écrans « serveur injoignable ». |
| Bouton « Page de statut (Instatus) » | Console du super-admin (`/platform/companies`). |

Les sondes sont publiques, sans jeton, jamais mises en cache, et ne révèlent aucun détail interne
(la cause d'une panne est écrite dans le journal du serveur : « Sonde database en échec… »).
Chaque vérification est limitée à 3 secondes : une sonde ne reste jamais suspendue.

## Étapes, le jour de la mise en ligne

1. **Instatus** : créer la page « Tupleo ».
2. **Domaine** : ajouter le domaine personnalisé `status.tupleo.app` dans Instatus et créer
   l'enregistrement DNS qu'il indique (vérifier que le forfait choisi inclut le domaine personnalisé).
3. **Composants** (ce que voient les utilisateurs), par exemple :
   - « Application » ;
   - « Base de données » ;
   - « Fichiers et pièces jointes ».
4. **Sondes** (surveillance automatique), une par composant, méthode GET, réponse attendue **200** :
   - Application → `https://<adresse-api>/api/v1/health/ready`
   - Base de données → `https://<adresse-api>/api/v1/health/ready/database`
   - Fichiers → `https://<adresse-api>/api/v1/health/ready/storage`

   Intervalle conseillé : 1 minute. Pour éviter les fausses alertes, ne déclarer la panne
   qu'après 2 échecs consécutifs si Instatus le propose.
5. **Front** : renseigner au build de production
   ```
   VITE_STATUS_PAGE_URL=https://status.tupleo.app
   VITE_STATUS_ADMIN_URL=<adresse de votre tableau de bord Instatus>
   ```
   puis reconstruire (`npm run build`). Sans ces variables, aucun lien n'apparaît.
6. **Vérifier** : ouvrir `https://status.tupleo.app`, puis la page de connexion de l'application
   (lien « État du service » en bas).

## Tester en local (sans Instatus)

```bash
curl -i http://localhost:3000/api/v1/health/ready            # 200 {"status":"ok",...}
curl -i http://localhost:3000/api/v1/health/ready/database   # 200
```
Arrêter PostgreSQL puis relancer la première commande : réponse **503** avec
`"database":"error"`. Les cas de panne sont aussi couverts par
`backend/src/services/health/health.service.spec.ts`.

## Non surveillé pour l'instant

- **Envoi des e-mails** : vérifier le serveur SMTP chaque minute serait coûteux et peu fiable ;
  une panne d'e-mails se voit dans le journal du serveur.
- **Tâches planifiées** : leur dernier résultat est visible dans Administration › Tâches planifiées.
