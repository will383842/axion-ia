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

Depuis que l'image ne la porte plus, la variable doit exister **avant** la mise en ligne, sinon le conteneur refuse de démarrer.

1. Tirer une valeur **neuve** (32 octets au hasard, base64 : `openssl rand -base64 32`), jamais l'ancienne.
2. La poser dans l'env Coolify, côté exécution seulement (pas « build »), et la **même** dans le secret de construction GitHub Actions.
3. Comparer sans afficher la valeur : empreintes `sha256` des deux copies, et n'afficher que « identique », « différente » ou « absente ».
4. Fusionner à une heure creuse. Les onglets déjà ouverts devront être rechargés une fois.
5. Pendant la bascule, ne pas utiliser `coolify-force-recreate.yml` : il retire le conteneur avant de redéployer.

Retour arrière : laisser la variable en place et revenir à l'image précédente, sans remettre l'ancienne clé.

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
