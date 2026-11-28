VERDICT A CORRIGER sha=d3381c2b (AUDIT) : tests/usine/inventaire/retouche-chat.test.ts:10-63 — annuler le reformatage multi-lignes des entrées `constantes` (garder une entrée par ligne `{ cle: "…", etat: "…", … }` et n'ajouter que la ligne `retoucheChat.facecamAnimeePlaquettes` + `constantes: 7`) : il casse la garde d'argent tests/retouche-chat/allumer-lecteur-chat-v20k.test.ts:92 (rouge neuf, vert sur master) ; ajouter aussi un test « mélange valide + refusée ⇒ la valide est rendue, … » pour src/moteurs/montage-facecam-animee/index.ts:529.

Tête vérifiée : `origin/video/S-15-b3-v21s` = `d3381c2bb7b8dc77fa84f44381c333a5ffb9e215` (tête inchangée). Studio cloné en lecture seule, `pnpm install --frozen-lockfile` OK. Aucun code du Studio modifié ni poussé (les mutations ont été faites dans un worktree jetable, supprimé ensuite).

## Diff (origin/master...origin/video/S-15-b3-v21s) : 10 fichiers, +382 / −12

- `src/moteurs/types.ts` (+2) : nouvelle variante `OperationMontage` `{ type: "plaquettesV4"; operations: unknown }`.
- `src/briques/retouche-portee/catalogues.ts` (+1) : `plaquettesV4: "final"`.
- `src/moteurs/montage-facecam-animee/index.ts` (+14/−4) : `CLE_PLAQUETTES_FA` ; dans `retoucher` (chemin de la retouche gratuite seulement, `gratuite() && priseCle`), des opérations TOUTES `plaquettesV4`, avec le réglage à `true` exact, sont appliquées au plan gardé puis re-rendues (`etatRepriseAuRenduV4`) ; toutes refusées ⇒ `RETOUCHE_PLAQUETTES_REFUSEE` ; tout autre mélange ⇒ le refus d'aujourd'hui, mot pour mot.
- `src/services/facecam-animee-retouche.ts` (+8/−1) : réglage `retoucheChat.facecamAnimeePlaquettes`, défaut `false`, seul `true` exact allume, une lecture qui lève éteint.
- `src/services/retouche-chat/pont-plaquettes-fa.ts` (nouveau, 34 l.) : pont sans appelant vers `lancerRetouche` ; un refus ne renvoie jamais le message d'origine.
- Tests : 2 nouveaux fichiers + 3 fichiers ajustés.

Périmètre : cohérent avec le nom de la branche, petit. **Aucun** fichier dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`. Aucun secret, aucune donnée de personne supprimée ni exposée.

## Argent, sécurité, données

- Chemin payant : aucun ajouté. Le nouveau chemin re-rend la version gardée : 0 transcription, 0 repérage, 0 appel au réalisateur (Opus), 0 vidéo, 0 plan de scènes, 0 lecture du plafond Claude (le test (b) compte les 6 doubles : 0 appel ; `lignesReelles` toutes à 0 centime ; `estimerRetouche` = 0 EUR). Le seul appel externe restant est le rendu, déjà gratuit dans la retouche gratuite (G12-09b).
- Refus AVANT l'appel : réglage éteint, opération mêlée, ou toutes refusées ⇒ échec non réessayable avant tout rendu (tests (a), (c), (d) : `payants + rendre = 0`).
- Réglage : éteint par défaut, `true` exact seulement, déclaré « eteint » dans l'inventaire des interrupteurs.
- Le nombre d'opérations lues est borné par `MAX_OPERATIONS` (pièce b1, déjà présente).
- Pont : le message d'origine (qui peut porter un montant) n'est jamais renvoyé ; aucun montant écrit (règles de fer contrôlées dans le test (f)).

## Tests lancés

- `npx vitest run` sur les 5 fichiers de test touchés : **5 fichiers, 64 tests, tous verts**.
- Suites voisines `tests/usine/ tests/retouche-chat/ tests/facecam-animee/ tests/briques/retouche-portee/`, branche contre master (rapport JSON, comparaison test par test) :
  - branche : 18 échecs / 2413 réussis ; master : 17 / 2399.
  - **1 rouge NEUF** : `tests/retouche-chat/allumer-lecteur-chat-v20k.test.ts` « ALLUMER-LECTEUR-CHAT-v20k · argent (plafond par vidéo 0,25 $) › (h) inventaire : les 3 clés de lecteur sont « allume »… ». Cause : la branche reformate (style Prettier, une propriété par ligne) les entrées de `tests/usine/inventaire/retouche-chat.test.ts`. Or la garde lit ce fichier comme du texte et cherche `{ cle: "retoucheChat.facecamAnimeeLecteur", etat: "allume"` sur UNE ligne. C'est une garde du bloc **argent** : la branche l'affaiblit de fait (rouge permanent). Le fichier n'est pas dans `scripts/echecs-connus.json`.
  - Les 17 autres échecs sont identiques sur master (hérités, hors périmètre).
- `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` : 154 erreurs sur la branche, 154 sur master, **ensemble identique après normalisation des positions ⇒ aucune erreur neuve**. (Sans augmenter la mémoire, tsc meurt en OOM sur les deux.)

## Mutations (worktree jetable, sur les 2 nouveaux fichiers de test)

| #   | Mutation                                                                                    | Résultat                                                                                                         |
| --- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| M1  | valeur connue lue « vraie au sens large » (`!!x`) au lieu de `=== true`                     | **rouge** (2 échecs : cas `"true"` et `1`)                                                                       |
| M2  | `operations.every(plaquettesV4)` → `some`                                                   | **rouge** (1 échec : test (c), mélange)                                                                          |
| M3  | suppression du refus `RETOUCHE_PLAQUETTES_REFUSEE` quand 0 opération appliquée              | **rouge** (2 échecs : tests (d))                                                                                 |
| M4  | le pont renvoie `String(e)` (message d'origine, avec montant)                               | **rouge** (1 échec : test (f))                                                                                   |
| M5  | refuser dès qu'UNE opération est refusée (`refus.length > 0`) au lieu de `appliquees === 0` | rouge **par accident seulement** (test « illisibles seulement ») : aucun test ne fixe la promesse du cas partiel |

## Ce qu'il faut corriger

1. **Bloquant** : `tests/usine/inventaire/retouche-chat.test.ts` lignes 10-63 et 81-90 : revenir au format d'origine (une entrée par ligne, `nombre` sur une ligne), en n'ajoutant que :
   `{ cle: "retoucheChat.facecamAnimeePlaquettes", etat: "eteint", appel: "src/services/facecam-animee-retouche.ts", motif: /lire\(PARAM_PLAQUETTES_FA, false\)\)\.catch\(\(\) => false\)\) === true/ }, // S-15-b3-v21s`
   et `constantes: 7`. Puis relancer `npx vitest run tests/retouche-chat/allumer-lecteur-chat-v20k.test.ts tests/usine/inventaire/retouche-chat.test.ts` (les deux doivent être verts). Vérifier que le formateur ne refait pas le reformatage (fichier exclu, ou `// prettier-ignore`, comme sur master).
2. **À ajouter** : le cas partiel de `src/moteurs/montage-facecam-animee/index.ts:529` (une opération valide + une sur un uid inconnu) n'a aucun test qui en dit la promesse. Comportement actuel : la valide est appliquée et rendue, la refusée est abandonnée sans le dire. Écrire le test qui fixe ce choix (nom explicite, p. ex. « une valide et une refusée ⇒ re-rendu avec la valide, 0 € »), ou décider de remonter les refus.

Le reste (moteur, service, pont, portée, tests (a) à (g)) est prouvé : il ne bloque pas, une fois les deux points ci-dessus traités.
