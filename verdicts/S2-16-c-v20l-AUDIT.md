VERDICT OK sha=21873c5d (AUDIT) — 5 fichiers (tableau-creation.ts, montage-tableau/index.ts, 2 inventaires, 1 test neuf) ; prononciations-branchees-v20l 16/16, inventaire 304/304, tests/tableau + montage-tableau 3666/3666 ; tsc 157 = 157 erreurs (base) ; 4 mutations à moi, 4 rouges

# Audit S2-16-c-v20l (argent, sécurité, données)

- Dépôt : `studio-axion-ia-public`, branche `origin/video/S2-16-c-v20l`, tête **21873c5dfff7a137f987b5e19a513523cfab722d** (tête attendue, inchangée).
- Clone en lecture seule dans `$TMPDIR` (`/tmp/claude-1001/studio` : seul `/tmp` écrivable du bac à sable). Dépendances : `pnpm install --frozen-lockfile` avec un magasin local (`--store-dir $TMPDIR/pnpm-store`), car le magasin par défaut est en lecture seule. Le lockfile n'a pas été modifié.
- Aucun fichier du Studio n'a été modifié. Les mutations ont été annulées (`git checkout -- src`, `git status` vide).
- Aucune fiche fournie (dépôt des plans privé) : le jugement porte sur le diff seul.

## Périmètre du diff (`git diff --stat origin/master...origin/video/S2-16-c-v20l`)

```
src/moteurs/montage-tableau/index.ts                |   4 +-
src/services/tableau-creation.ts                    |  84 ++++-
tests/tableau/prononciations-branchees-v20l.test.ts | 411 +++++++++
tests/usine/inventaire/divers.test.ts               |   3 +-
tests/usine/inventaire/tableau.test.ts              |   3 +-
```

- Le diff est petit et cohérent avec le nom de la branche (S2-16-c : base de prononciation appliquée au tableau, derrière un drapeau figé au lancement, éteint).
- Le diff ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, et n'ajoute aucun secret.
- `tests/usine/inventaire/tableau.test.ts` déclare la nouvelle clé `tableau.prononciations` avec l'état « éteint » et un motif qui exige `=== true`. Le compteur passe de 4 à 5 constantes. La garde est renforcée, pas affaiblie.
- `tests/usine/inventaire/divers.test.ts` ajoute l'exclusion `services/epingles/inserer-epingle.ts:PREFIXE_PLAN_INSERTION + s.cle` (« memoire », une donnée et non un interrupteur). Ce changement est **hors du sujet de la branche, mais justifié** : sur `origin/master` (d7942917), le test « recensement : chaque appel lireParametre… » est **déjà rouge** sur cet appel, introduit par #1856. La branche répare donc un rouge hérité. Elle n'affaiblit aucune garde : il s'agit d'une clé de plan de rejeu, pas d'un drapeau.

## Argent : plafond écrit et refus avant l'appel payant

- **Prix confirmé** (`fabriquerVideoTableau`) :
  - Le réglage `tableau.prononciations` est lu **une seule fois**, et seul `true` exact l'allume (une lecture en échec vaut « éteint »).
  - La distribution réécrite est calculée **avant** le prix. La même liste `prononciationsActives(...)` sert au prix, à la décision de réutiliser la voix et au drapeau figé dans les entrées.
  - Le refus `accord-requis` intervient **avant** tout lancement si l'accord est inférieur au montant.
- **Plafond côté moteur** : `fabriquer.ts` appelle `avantLecture: () => o.budget.verifierEtReserver(estimation)`, et l'estimation est calculée sur `texteVoixTableau(fiche, prononciations)`. Le montant est donc réservé et refusé **avant** la lecture payante de la voix, sur le texte réellement lu. Le moteur ne transmet les prononciations que si le drapeau des entrées vaut `=== true`. Si la liste change entre le prix et le lancement, la réservation du moteur, plafonnée par l'accord (`verifierEtReserverSelonOrigine`), refuse sans rien payer.
- **Voix déjà payée** : `voixDejaPayee` compare désormais aussi `texteVoixTableau` (prononciations de la voix payée contre prononciations du lancement). Une voix payée avec une autre liste n'est plus annoncée « réutilisée » à 0 €.
- **Brouillon** : l'affichage du prix et de l'état de la voix suit la même lecture.
- **Retouche d'un tableau ancien** (sans drapeau) : la base n'est pas appliquée (test e).

## Données

- Aucune suppression ni exposition de données de personnes.
- `entrees` est relu juste avant l'écriture (`fraiche`). Une écriture concurrente n'est plus perdue (un test le couvre).
- `distributionDuTableau()` est une lecture pure.

## Tests lancés

- `npx vitest run tests/tableau/prononciations-branchees-v20l.test.ts tests/usine/inventaire` : 13 fichiers, **304/304** réussis.
- `npx vitest run tests/tableau src/moteurs/montage-tableau` (non-régression) : **226 fichiers réussis, 2 ignorés ; 3666 tests réussis, 41 ignorés**.
- `npx tsc --noEmit -p .` (8 Go de tas) : 157 erreurs sur la branche, **157 identiques** sur la base de fusion e5c2c574 (`diff` vide). Aucune erreur neuve. Les erreurs préexistantes viennent surtout de `remotion`, absent des `docs/` et des tests.
- Chaque comportement ajouté a un test dont le nom dit la promesse : (a) à (i), plus « prix au lancement = montant réservé par le moteur », « le prix annoncé = le montant réclamé … distribution réécrite », « une voix payée sans/avec prononciations n'est pas réutilisée … », « mêmes prononciations des deux côtés : … réutilisée à 0 € », « le brouillon affiche le prix et l'état de voix … » et « une écriture des entrées pendant le dépôt de la fiche n'est pas perdue ».

## Mutations (les miennes, toutes rouges)

1. `voixDejaPayee` : `memeTexteDit && memeVoix` remplacé par `memeTexteDit` (réutilisation sans comparer la voix). **3 tests rouges** (voix payée sans/avec prononciations, brouillon).
2. Prix de `fabriquerVideoTableau` : `estimerFabrication(…, [], …)` au lieu de `prononciationsCourantes`. **2 tests rouges** (prix = montant réservé ; portée et distribution réécrite).
3. Moteur `index.ts` : `?.prononciations === true` devient un simple test de vérité (`?.prononciations &&`). **1 test rouge** ((d) `"true"` et `1` restent éteints).
4. Brouillon : `coutVoixDe(…)` sans les prononciations. **1 test rouge** (le brouillon affiche le prix…).

## Remarques non bloquantes

- `etatBrouillon` appelle `distributionDuTableau()` même quand le drapeau est éteint. C'est une lecture inutile mais sans effet, et sans risque d'argent.
- Comme la correction de `divers.test.ts` répare aussi master, une fusion d'une autre branche qui fait la même réparation créera un conflit trivial.
