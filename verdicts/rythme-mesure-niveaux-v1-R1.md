VERDICT OK sha=a8cbd948 (R1) — 2 fichiers (src/briques/composition/rythme-mesure-niveaux.ts +145, tests/briques/composition/rythme-mesure-niveaux.test.ts +268), 26/26 tests verts, tsc strict OK sur le module, 4 mutations lancées (3 tuées, 1 survit)

Tête vérifiée : a8cbd948eb374f48a5e41c54b7e7e923d9c6454f (conforme).

## Périmètre

- Le diff contient 2 fichiers, 413 insertions, 0 suppression : la brique pure et son test. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Cohérent avec le nom de la branche.
- Aucun test existant de master n'est modifié (aucune suppression dans le diff). La fiche n'étant pas fournie, je ne peux pas juger si des tests de master devaient être élargis. Le diff n'en élargit aucun.

## Revue du code

- Pure : pas d'horloge, de réseau, de hasard ni d'import. Ne lève jamais : entrée non tableau, durée nulle ou illisible, coupes NaN, ±Infinity ou hors `[0, durée]` sont ignorées et signalées.
- Bornes incluses. La comparaison se fait sur la valeur arrondie au dixième. Médiane paire = moyenne des deux plans du milieu. Doublons dédupliqués. Coupe posée sur la fin : plan nul, pas de plan négatif. Tranche finale bornée par `Math.min(…, nbTranches - 1)`.

## Vérifications

- Dépendances : `pnpm install --frozen-lockfile` impossible (magasin pnpm en lecture seule, EROFS) et `npm ci` impossible (lockfile pnpm). Le test a donc été lancé avec le vitest 2.1.9 d'axion-ia, via une config minimale (alias `@` → `src` du Studio, PostCSS neutralisé) : 26 passed / 26.
- `tsc --noEmit -p .` n'a pas pu être lancé sur tout le Studio (pas de node_modules). `tsc --strict --noEmit` sur le seul module de production : OK. Le fichier de test n'a pas été typé.
- Mutations sur le module de production :
  - `coupe <= duree` → `<` : tuée.
  - `> planMedianSMax` → `>=` : tuée.
  - suppression de la déduplication : tuée.
  - suppression du `Math.min` de la dernière tranche : **survit**.

## Promesses ↔ tests nommés

- Tolérances et bornes incluses : « les trois niveaux et leurs bornes, incluses », « les bornes des tolérances sont incluses », « un cran au-delà de la borne du haut déclenche la réserve ».
- Série de référence 114 coupes / 222,6 s : trois tests dynamique, sobre et standard (français, niveau cité dans la réserve).
- Durées courte et longue : trois tests (1,5 s, 2 s, 30 min).
- Entrées dégradées : mesure à 0, coupes illisibles ou hors durée, non-tableau.
- Doublons et ordre, coupe sur la fin, niveau inconnu, arrondi affiché = jugé (2,425 → 2,4), entrée non modifiée, garde statique de pureté.
- Chaque comportement ajouté a un test dont le nom dit la promesse.

REMARQUES NON BLOQUANTES :

- La mutation sur le `Math.min` de la dernière tranche survit. Ajouter un test avec une durée multiple de 30 000 ms et une coupe exactement sur la fin (ex. coupes [30000], durée 30000) : `parTranche30s` doit valoir `[1]`, sans NaN ni tranche hors tableau.
- Un niveau inconnu combiné à une entrée vide ou à une durée nulle ne produit pas la réserve « niveau inconnu » : le retour anticipé passe avant. Pas de défaut réel, mais le comportement n'est pas figé par un test.
- `tsc --noEmit -p .` complet et `pnpm lint` du Studio n'ont pas été exécutés (voir Vérifications). À rejouer en CI. Le fichier de test n'a pas été typé.
