VERDICT A CORRIGER sha=47828300 (R1) : tests/tableau/boucle-effet-v21r.test.ts:7 import « ../../../src/... » (et chemin() l.16 « ../../../studio-rendu ») sort du dépôt → erreur tsc NEUVE TS2307, écrire « ../../src/... » / « ../.. » ; et studio-rendu/compositions/tableau/trois-styles/PageTableau.tsx:875-881 (fondu vers le support en boucle) n'est prouvé que par lecture de TEXTE : la mutation « noircir quand même après drawImage » survit, ajouter un test de comportement (contexte 2D factice) nommé « en boucle, PageTableau ne peint jamais de noir et peint sc.sup.fond à l'opacité f »

Relecteur R1 — exactitude, régressions, cas limites. Aucune fiche fournie (dépôt des plans privé) : jugé sur le diff seul.

## Tête

- `origin/video/BOUCLE-TABLEAU-b-v21u` = `47828300fc131d09d344c0093ef6e4d56a6ad37b` : tête conforme.

## Périmètre du diff (origin/master...branche)

8 fichiers, +168/−8 : `src/briques/tableau-scene/proprietes.ts`, `reference/types.ts`,
`studio-rendu/compositions/tableau/reference/PageReference.tsx`, `PageReference3.tsx`,
`trois-styles/PageTableau.tsx`, `tests/segments-rendu/version-compositions.json`,
`tests/tableau/boucle-effet-v21r.test.ts`, `tests/tableau/boucle-tableau-rendu-v21u.test.ts`.

- Petit, cohérent avec le nom de branche (porte `finEnBoucle`, éteinte, sans appelant).
- Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret.
- Les 3 empreintes de `version-compositions.json` correspondent au `sha256sum` réel des fichiers.

## Tests lancés

- `npx vitest run tests/tableau/boucle-effet-v21r.test.ts tests/tableau/boucle-tableau-rendu-v21u.test.ts` : 13/13 verts.
- `npx vitest run tests/segments-rendu tests/tableau/reference-1 tests/tableau/reference-3` : 26 fichiers, 313 verts, 4 ignorés.
- (`tests/tableau` complet : interrompu après 9 min, non concluant, non compté.)

## tsc — 1 erreur NEUVE (bloquant)

`npx tsc --noEmit -p .` (NODE_OPTIONS=--max-old-space-size=8192) sur master : 188 lignes ; sur la branche : 189.
Seule différence :

```
tests/tableau/boucle-effet-v21r.test.ts(7,…): error TS2307: Cannot find module '../../../src/briques/tableau-scene/reference/charte'
```

Le fichier est dans `tests/tableau/` (profondeur 2) : `../../../` sort du dépôt. Vitest le résout quand même
à l'exécution (repli de résolution de Vite), d'où le vert trompeur. Même faute dans `chemin()` (l. 16,
`"..", "..", ".."` + `studio-rendu`), invisible pour tsc car calculé. Correctif : `../../src/...` et `"..", ".."`.

## Mutations (sur la branche, tests des deux fichiers touchés)

| #   | Mutation                                                                                      | Résultat                                             |
| --- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| M1  | PageReference : voile toujours `#000000`                                                      | tuée (2 échecs)                                      |
| M2  | PageReference3 : condition inversée                                                           | tuée (2 échecs)                                      |
| M3  | proprietes.ts : `finEnBoucle` posé sur TOUTES les scènes                                      | tuée (test b)                                        |
| M4  | proprietes.ts : `=== true` → valeur vraie (truthy)                                            | tuée (test b, valeurs "true"/1)                      |
| M5  | PageTableau : après `drawImage(sc.sup.fond)`, `fillStyle="#000"; fillRect(0,0,W,H)` en boucle | **SURVIT**                                           |
| M6  | PageTableau : bloc `if (false) {}` ajouté                                                     | survit (neutre, attendu)                             |
| M7  | PageTableau : branche boucle jamais prise (`&& W < 0`)                                        | tuée, mais uniquement par la correspondance de texte |

## Promesses et tests nommés

- « éteint = identique » : prouvé par (a) et (b) (comportement, `proprietesScenes`).
- « dernière scène seulement ; seul `true` compte » : prouvé par (b) (M3, M4 tuées).
- « voile vers le fond de la charte en boucle, noir sinon » pour PageReference et PageReference3 : prouvé
  par le test de rendu `renderToStaticMarkup` (M1, M2 tuées). Bon test.
- « jamais vers le noir en boucle » pour **PageTableau** (reference/3 avec `tableau`, atteint via
  `TableauScene.tsx:35`) : **non prouvé**. Le test (c) ne fait que compter des chaînes dans le source ;
  M5 le traverse. Le nom du test (c) promet un comportement que rien ne vérifie pour le canvas.
- « même durée de fondu » (d) et « sans appelant » (e) : gardes textuelles, acceptables pour leur objet.
- Remarque (non bloquante) : (c) fige la ligne 876 exacte de PageTableau.tsx — fragile au moindre ajout au-dessus.

## À faire

1. `tests/tableau/boucle-effet-v21r.test.ts:7` : `../../src/briques/tableau-scene/reference/charte` ; l. 16 : `"..", ".."` ; revérifier tsc = 0 erreur neuve.
2. Ajouter un test de comportement de la fin de `PageTableau` (exporter `dessiner` ou rendre via un contexte 2D
   factice qui enregistre `fillStyle`/`fillRect`/`drawImage`/`globalAlpha`) : en boucle, aucun remplissage
   noir et `drawImage(sc.sup.fond)` à `globalAlpha = f` ; sans boucle, `rgba(0,0,0,f)`. M5 doit mourir.
