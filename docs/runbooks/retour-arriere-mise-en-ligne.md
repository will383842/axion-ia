# Retour arrière d'une mise en ligne (R15), sur demande seulement

À utiliser quand le site est cassé ET qu'éteindre l'interrupteur en cause ou annuler la PR ne va pas
assez vite. Le script `scripts/ops/retour-arriere.sh` remet en ligne l'image déjà construite d'une
version précédente (pas de nouvelle construction).

Autre procédure, par le workflow (`forcer=true`, avec reconstruction) : [`R10-coolify-deploy-fail.md`](R10-coolify-deploy-fail.md), « Rollback ».

## Ce qu'il ne fait pas

- **Il refuse** si une migration sépare les deux versions : corriger vers l'avant.
- **Le worker ne recule pas** (Coolify le construit depuis `main`). Après le retour, le site est ancien
  et le worker récent : voir `AGENTS.md`, « RÈGLE SYMÉTRIQUE ». Ne jamais ramener le worker sous #2057.
- Il ne note rien en base (aucune trace dans `SeoDeploiement`) : noter à la main qui, quand, quels SHA.

## Clé des Server Actions (`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`)

Depuis que l'image ne la porte plus, la variable doit exister sur le serveur **avant** la mise en ligne,
sinon le conteneur refuse de démarrer. Suivre l'ordre ci-dessous, avec l'accord de Will.

### Ordre de pose

1. Dans Coolify, sur le site : vérifier que le contrôle de santé est actif, ou lu dans le Dockerfile.
   Ne pas utiliser `coolify-force-recreate.yml` pendant toute la pose.
2. Sur un poste sûr, tirer une valeur **neuve**, jamais l'ancienne, sans l'afficher :
   `umask 077; openssl rand -base64 32 | tr -d '\n' > <fichier-de-la-clé>`.
   Noter son empreinte : `sha256sum <fichier-de-la-clé>`.
3. Dans Coolify, sur le **site seulement** : créer `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` avec le contenu
   du fichier. Exécution cochée, « build » décochée, pas « preview ». Rien sur le worker.
   **Ne pas toucher au secret GitHub à cette étape.**
4. Passer la PR en « prête », attendre la CI verte, fusionner à une heure creuse.
5. Dans le journal de construction, lire « clé retirée ». « Non fournie » veut dire que le secret de
   construction GitHub est absent.
6. Vérifier la mise en ligne :
   - attendre que l'en-tête `x-axion-build-sha` donne le commit de la fusion, ou un plus récent ;
   - dans le conteneur, lancer `printf %s "$NEXT_SERVER_ACTIONS_ENCRYPTION_KEY" | sha256sum` :
     l'empreinte doit être celle de l'étape 2 ;
   - essayer un formulaire public et une action de la console (recharger d'abord les onglets ouverts).
7. Vérifier qu'aucun run de `deploy-coolify.yml` d'un commit antérieur à la fusion n'est en cours ou en
   file. **Alors seulement** : `gh secret set NEXT_SERVER_ACTIONS_ENCRYPTION_KEY < <fichier-de-la-clé>`.
   **Ne plus jamais relancer une construction d'un commit antérieur à la fusion.**
8. À la construction suivante : relire « clé retirée », refaire les essais de l'étape 6 (onglets à
   recharger une fois de plus), puis effacer le fichier de la clé.

Un secret GitHub ne se relit pas : poser les deux depuis le même fichier, et comparer l'empreinte du
fichier à celle lue dans le conteneur.

### Si ça échoue

- **Conteneur refusé, variable absente ou mal formée** : poser ou corriger la variable sur le serveur,
  puis « Redeploy » du site chez l'hébergeur. Ne pas chercher à revenir à l'image précédente : le script
  de retour arrière refuse tant que la version en ligne est encore l'ancienne.
- **Autre panne** : garder la variable, puis suivre « Pas à pas » ci-dessous.

### Retour arrière

1. **D'abord**, supprimer le secret de construction :
   `gh secret delete NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`.
2. Ensuite seulement : annuler la PR, forcer une étiquette antérieure ou relancer une ancienne
   construction.
3. Laisser la variable du serveur en place, sans remettre l'ancienne clé.

## Pas à pas

1. `git fetch origin` dans un clone à jour, puis `docker login ghcr.io` (jeton avec écriture des paquets).
2. Choisir le SHA visé (la version en ligne avant la fusion fautive) : `git log --oneline origin/main`.
3. Essai à blanc : `scripts/ops/retour-arriere.sh <SHA>`.
4. Couper la mise en ligne automatique, sinon `main` revient en moins de 10 min :
   `gh workflow disable deploy-coolify.yml -R will383842/axion-ia`, et attendre qu'aucun run ne tourne.
5. Poser `COOLIFY_URL`, `COOLIFY_API_TOKEN`, `COOLIFY_APP_UUID` (et, pour la purge,
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`), puis
   `scripts/ops/retour-arriere.sh <SHA> --appliquer`.
6. **Après** : `git revert` de la cause, fusion, puis
   `gh workflow enable deploy-coolify.yml` et `gh workflow run deploy-coolify.yml`.
   Ne pas oublier cette étape : tant que le workflow est désactivé, plus rien ne part en ligne.

## Essai à faire une fois (critère de fin de la fiche)

Version N-1 servie en moins de 25 min, puis refus constaté avec une migration entre les deux SHA.
