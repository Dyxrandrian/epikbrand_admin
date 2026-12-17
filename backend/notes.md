Voici la fin de l'étape 25b. Je donne d'abord trois correctifs aux gestionnaires déjà livrés, puis le gestionnaire users, le registre, les brouillons, le service, les DTO, le contrôleur et le module.

Pour le gestionnaire users, j'ai relu dans la transcription le code d'invitation de l'étape 5, au lieu de deviner ses signatures. Il réutilise UserTokenService.issue(manager, …) et MailService.sendInvitation(…).

Correctifs aux gestionnaires déjà livrés

En relisant mes requêtes d'insertion, j'ai trouvé trois choses que je ne peux pas garantir avec votre base :

Des conversions vers des noms de types enum que je n'ai pas confirmés : project_status, task_priority, expenses_payment_method_enum.
Un ON CONFLICT (company_id, name) sur expense_categories, dont je ne connais pas la contrainte d'unicité.
Une sous-tâche écrite avec un paramètre $5::task_priority, pour la même raison.

PostgreSQL déduit lui-même le type d'un paramètre placé dans un INSERT … VALUES à partir de la colonne cible. Les conversions sont donc inutiles et leur suppression est plus sûre.
