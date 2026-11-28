VERDICT A CORRIGER sha=2a8bdaf0 (R1) : tests/facecam/p03b-options-fournisseur.test.ts:21 — `const fetch = (async …) as typeof fetch` se référence lui-même (TS7022, erreur tsc NEUVE absente de master) : renommer la constante locale (ex. `fauxFetch`, rendue sous `{ appels, fetch: fauxFetch }`) ou écrire `as typeof globalThis.fetch`.

## Contexte

- Dépôt : `will383842/studio-axion-ia-public`, branche `video/P-03B-CLIENT-OPTIONS-v1`, tête vérifiée `2a8bdaf05824b2278853fa6e790ba0878ffa7bb6` (préfixe `2a8bdaf0` attendu : tête inchangée).
- Aucune fiche fournie (dépôt des plans privé) : jugement sur le diff seul.
- Lecture seule : aucun code du Studio modifié ni poussé ; les mutations ont été annulées (`git status` propre à la fin).

## Diff (3 fichiers, +136)

- `src/fournisseurs/facecam/client.ts` (+10) : `DemandeFacecam` gagne `imagesParSec?: number` et `normaliser?: boolean` (types + commentaires). Aucun changement d'exécution : `soumettre` faisait déjà `JSON.stringify(demande)`, qui transmet les champs fournis et omet les `undefined`.
- `src/fournisseurs/facecam/simulation.ts` (+1) : commentaire seul.
- `tests/facecam/p03b-options-fournisseur.test.ts` (+125) : 5 tests.
- Périmètre : petit, cohérent avec le nom de branche ; ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret.

## Ce qui a été lancé

- `npx vitest run tests/facecam/p03b-options-fournisseur.test.ts` : 5/5 verts.
- Tests voisins (`facecam-fondations`, `facecam-chaine`, `facecam-garde-travaux`, `v5-reprise-redemarrages`, `h-facecam-multicamera`) : verts.
- `npx eslint` sur les 3 fichiers : propre.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=12000`, OOM à 4 Go sinon), sur master puis sur la branche, sorties comparées par `diff` :
  - erreurs d'environnement communes aux deux (module `remotion` absent, `RouteContext`/`LayoutProps` non générés) : identiques ;
  - **UNE erreur neuve**, sur la branche seulement :
    `tests/facecam/p03b-options-fournisseur.test.ts(21,9): error TS7022: 'fetch' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.`
    La constante locale `fetch` masque le `fetch` global, donc `as typeof fetch` désigne la constante elle-même. La consigne exige « aucune erreur neuve » : bloquant.

## Mutations (client / simulation, test de la branche relancé à chaque fois)

| Mutation                                                                              | Résultat                                       |
| ------------------------------------------------------------------------------------- | ---------------------------------------------- |
| M1 : le client ne recopie que `idTravail/source/depots/parametres` (options filtrées) | tuée (2 échecs)                                |
| M2 : `imagesParSec` par défaut à 25 quand absent                                      | tuée (3 échecs)                                |
| M3 : `normaliser: false` perdu (`\|\| undefined`)                                     | tuée (1 échec, test « false n'est pas perdu ») |
| M4 : `normaliser` par défaut à `true`                                                 | tuée (3 échecs)                                |
| M6 : la simulation rejette `normaliser: false`                                        | tuée (1 échec)                                 |

Chaque comportement ajouté (corps inchangé sans option, transmission telle quelle avec option, `false` conservé, simulation tolérante) a un test dont le nom dit la promesse.

## Remarques non bloquantes (à trancher par l'auteur)

1. Les commentaires disent « Route `image` seulement » / « Route `son` seulement », mais rien ne l'impose : `imagesParSec` passé sur `/son` est transmis tel quel. Mutation M7 (retirer `imagesParSec` hors `/image`) : **survit**. Si la restriction par route est une promesse, il faut du code et un test ; sinon, reformuler le commentaire en « destiné à la route … ».
2. Aucune validation des valeurs : `imagesParSec: NaN` ou `Infinity` est sérialisé en `null` par `JSON.stringify` et part tel quel au conteneur. Le diff ne promet rien à ce sujet, donc ce n'est pas exigé ici.
3. Le test de simulation vérifie que le résultat de `suivre` ne contient pas les options : c'est vrai par construction (`resultatSimule` ne recopie jamais la demande), donc ce test est faible ; la promesse « acceptées sans erreur » est, elle, bien couverte par les `resolves`.
4. `expect(corps).toBe(JSON.stringify(IMAGE_SANS_OPTIONS))` compare à la sérialisation du même objet ; c'est le `toEqual` sur le littéral recopié qui fige réellement l'ancien corps (suffisant).

## Pour passer OK

Corriger la ligne 21 du test (renommage ou `typeof globalThis.fetch`), puis revérifier que `tsc --noEmit -p .` ne rend aucune erreur absente de master.
