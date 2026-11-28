VERDICT A CORRIGER sha=47828300 (R2) : tests/tableau/boucle-effet-v21r.test.ts:7 (et :17) chemins « ../../../ » qui sortent du dépôt (erreur tsc TS2307 NEUVE) → importer « @/briques/tableau-scene/reference/charte » et calculer « ../../studio-rendu/… » ; studio-rendu/compositions/tableau/trois-styles/PageTableau.tsx:879 fondu canvas vers le support sans test de comportement (mutation M6 survivante) → ajouter un test qui fait tourner `dessiner` sur un contexte factice et vérifie l'alpha à mi-fondu et en fin de vidéo, avec et sans finEnBoucle.

## Contexte

- Dépôt : `will383842/studio-axion-ia-public`, branche `video/BOUCLE-TABLEAU-b-v21u`, tête vérifiée **47828300fc131d09d344c0093ef6e4d56a6ad37b** (tête inchangée).
- Relecteur R2, indépendant, sans fiche (le dépôt des plans est privé). Aucun code du Studio n'a été modifié ni poussé ; toutes les mutations ont été annulées (`git checkout -- src studio-rendu`, arbre propre ensuite).
- Dépendances : `pnpm install --frozen-lockfile` (avec un magasin pnpm temporaire, celui du runner est en lecture seule).

## Diff (origin/master...47828300) : 8 fichiers, +168 / −8

- `src/briques/tableau-scene/proprietes.ts` : champ `finEnBoucle?: true` dans `EntreeScenes`, posé seulement sur la dernière scène et seulement si `=== true`.
- `src/briques/tableau-scene/reference/types.ts` : champ `finEnBoucle?: true` dans `ProprietesReference`.
- `studio-rendu/.../reference/PageReference.tsx` et `PageReference3.tsx` : le voile de fin prend le fond de la charte au lieu de `#000000` quand `r.finEnBoucle`.
- `studio-rendu/.../trois-styles/PageTableau.tsx` : en boucle, fondu vers `sc.sup.fond` (support vide) au lieu du noir.
- `tests/segments-rendu/version-compositions.json` : trois empreintes mises à jour (attendu, la suite `tests/segments-rendu` passe : 15 fichiers, 128 tests).
- Deux fichiers de test.

Taille et périmètre : cohérents avec le nom de la branche. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Éteint par défaut, sans appelant (le test (e) le vérifie).

## Tests lancés

- `npx vitest run tests/tableau/boucle-effet-v21r.test.ts tests/tableau/boucle-tableau-rendu-v21u.test.ts` : 2 fichiers, **13/13 verts**.
- `npx vitest run tests/segments-rendu` : 15 fichiers verts (128 réussis, 4 sautés).
- `npx tsc --noEmit -p .` (NODE_OPTIONS=--max-old-space-size=7000) sur la branche ET sur `origin/master` : 155 erreurs contre 154 (les erreurs existantes viennent de l'environnement : `remotion` absent à la racine, types Next `RouteContext`/`LayoutProps` non générés). **Une erreur NEUVE** :
  `tests/tableau/boucle-effet-v21r.test.ts(7,58): error TS2307: Cannot find module '../../../src/briques/tableau-scene/reference/charte'`.
  Les deux autres différences sont des réordonnancements d'unions dans des messages d'erreur déjà présents.

## Défaut 1 (bloquant) : chemins qui sortent du dépôt

`tests/tableau/boucle-effet-v21r.test.ts:7` importe `../../../src/...` depuis `tests/tableau/` : on remonte TROIS niveaux, donc on sort du dépôt (`<racine>/../src`, qui n'existe pas). Vitest passe quand même, sans doute parce que Vite ramène les identifiants « /tests/tableau/… » à la racine du projet, ce qui écrase le `..` en trop ; tsc, lui, refuse (TS2307 ci-dessus). Même défaut ligne 17 (`chemin()` commence par `"..", "..", ".."` vers `studio-rendu`) : invisible pour tsc parce que le chemin est calculé, mais tout aussi faux.
**À faire** : `import { … } from "@/briques/tableau-scene/reference/charte"` (alias déjà déclaré dans `vitest.config.mts`) et `["..", "..", "studio-rendu", …]` ligne 17.

## Mutations (6 faites, 5 tuées, 1 survivante)

| #   | Mutation                                                                                                                                                    | Résultat                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| M1  | `proprietes.ts` : retirer `&& s === scenes[scenes.length - 1]` (champ sur toutes les scènes)                                                                | tuée par (b)                                 |
| M2  | `proprietes.ts` : `entree.finEnBoucle === true` → `entree.finEnBoucle` (garde stricte retirée)                                                              | tuée par (b)                                 |
| M3  | `PageReference3.tsx` : voile toujours `#000000`                                                                                                             | tuée par le test de rendu (voile) et par (c) |
| M4  | `PageReference.tsx` : condition inversée `!r.finEnBoucle`                                                                                                   | tuée par le test de rendu (voile) et par (c) |
| M5  | `PageTableau.tsx` : garde `&& !r.finEnBoucle` retirée (noir ET support en boucle)                                                                           | tuée par (c), test qui ne lit que le TEXTE   |
| M6  | `PageTableau.tsx` : après le fondu, ajout de `g.globalAlpha = 1; g.drawImage(sc.sup.fond, 0, 0);` (le support recouvre tout, opaque, dès le début du fondu) | **SURVIT : 13/13 verts**                     |

## Défaut 2 (bloquant) : le chemin canvas n'a pas de test de comportement

Pour `PageTableau.tsx`, la seule protection est le test (c), qui cherche des chaînes exactes dans le fichier source. Toute modification qui laisse ces chaînes intactes passe (M6). Le comportement promis, « le fondu de fin va vers la page vide, à la même durée », n'est donc pas démontré pour le style trois-styles. Les deux pages Remotion ont, elles, un vrai test de rendu (`renderToStaticMarkup`), qui est bon.
**À faire** : un test qui appelle le dessin de fin avec un contexte 2D factice (enregistrement de `fillRect`/`drawImage`/`globalAlpha`) et vérifie : sans `finEnBoucle`, un `fillRect` noir d'alpha `f` et aucun `drawImage(sc.sup.fond)` ; avec, un seul `drawImage(sc.sup.fond)` à `globalAlpha = f`, puis `globalAlpha` remis à 1 ; `f = 0` avant le fondu, `f = 0,5` à mi-fondu, `f = 1` en fin de vidéo.

## Remarques (non bloquantes)

- `tests/tableau/boucle-tableau-rendu-v21u.test.ts:44` : `pt.split("\n")[875]` fige un numéro de ligne de `PageTableau.tsx` ; la moindre ligne ajoutée plus haut fera rougir ce test sans régression réelle. À remplacer par le test de comportement ci-dessus.
- Le test (a) compare `proprietesScenes(entree())` à `proprietesScenes({ ...entree() })` : les deux appels sont identiques par construction, donc la comparaison ne prouve rien. La vraie preuve « éteint = identique » est l'absence de la clé et (b) (`sans(on)` égal à `base`), qui suffisent.
- Nommage des tests : les noms disent bien leur promesse (« dernière scène seulement », « jamais vers le noir en boucle », « sans appelant »). Le test (c) annonce un comportement mais ne vérifie que du texte.
