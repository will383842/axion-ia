VERDICT A CORRIGER sha=9cd5aa25 (AUDIT) : src/services/tableau-creation.ts:1250 (+ appels l.538 et l.1426) — sens inverse du correctif ARGENT : voix payée AVEC prononciations (drapeau allumé), réglage ÉTEINT ensuite ⇒ `prononciations === undefined` court-circuite la comparaison, la console annonce « réutilisée » à 0 € sans accord, mais le moteur relit la voix (texte non substitué ⇒ autre `cleVoix`) et la paie sous son propre devis (prouvé : 1 lecture de voix payante vs 0 drapeau allumé) ; comparer TOUJOURS `texteVoixTableau(avant, prononciationsDeLaVoixPayee(version))` à `texteVoixTableau(fiche, prononciations ?? [])`, et ajouter le test « une voix payée avec prononciations n'est pas réutilisée quand les prononciations sont éteintes » (console ET brouillon).

# Audit argent, sécurité, données — studio-axion-ia-public, branche video/S2-16-c-v20l

## Tête et périmètre

- Tête vérifiée : `9cd5aa25f1d0c61b6de523d94a5163d49070206c` (début `9cd5aa25` attendu : conforme, pas de « TÊTE CHANGÉE »).
- `git diff --stat origin/master...origin/video/S2-16-c-v20l` : 5 fichiers, +456 / −20.
  - `src/moteurs/montage-tableau/index.ts` (+2/−1)
  - `src/services/tableau-creation.ts` (81 lignes modifiées)
  - `tests/tableau/prononciations-branchees-v20l.test.ts` (nouveau, 385 lignes)
  - `tests/usine/inventaire/tableau.test.ts` (+1 constante `tableau.prononciations`, éteinte ; compte 4 → 5)
  - `tests/usine/inventaire/divers.test.ts` (+1 exclusion `inserer-epingle.ts`)
- Aucun fichier sous `.github/**`, `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret, aucune clé, aucune URL privée dans le diff.
- L'entrée `divers.test.ts` est hors du sujet de la branche, mais **justifiée** : sur `origin/master`, `tests/usine/interrupteurs-inventaire.test.ts` est ROUGE (« services/epingles/inserer-epingle.ts:84 : appel à clé non résolue `PREFIXE_PLAN_INSERTION + s.cle` ni en table ni exclu ») ; la branche répare ce rouge hérité (vert sur la branche).
- Taille et cohérence avec le nom (base de prononciation appliquée au tableau, sous drapeau figé au lancement, éteint) : OK.

## Le défaut bloquant (argent)

Chemin payant : la voix du tableau. Le moteur `estimer()` du tableau rend 0 (`index.ts:725`), donc `lancerFabrication` ne demande aucun accord ; la réservation du moteur (`tableau-branchements.ts:138-142`) passe **son propre devis** comme accord (`e.centimes`). **Le seul refus avant dépense qui porte l'accord de Will est donc celui de `fabriquerVideoTableau`** (`montant > 0 && accord < montant`, l.1430). Si ce montant vaut 0 à tort, la voix est payée sans accord (dans la limite du budget global seulement).

`voixDejaPayee` (l.1250) :

```ts
const memeVoix =
  prononciations === undefined ||
  texteVoixTableau(avant, prononciationsDeLaVoixPayee(version)) ===
    texteVoixTableau(fiche, prononciations);
```

Le correctif traite « voix payée SANS prononciations, drapeau maintenant ALLUMÉ » (relevé du verdict 0dbcb85b), mais pas l'inverse : drapeau éteint ⇒ `undefined` ⇒ `memeVoix = true`, même si la voix payée avait été lue AVEC les prononciations (commande d'alors : `entrees.tableau.prononciations === true`). Ce cas n'existait pas avant la branche (aucune voix n'était lue avec prononciations) : c'est la branche qui le crée, dès qu'on rallume puis éteint le réglage (geste naturel pour couper une fonction qui pose problème).

Preuves (tests jetables écrits dans le clone, retirés ensuite ; aucun code du Studio modifié ni poussé) :

1. Console — `payerLaVoixPuisRouvrir(BASE_REPONSES, true)` puis `ecrireParametre(PARAM_PRONONCIATIONS_TABLEAU, false)` puis `fabriquerVideoTableau(videoId, undefined, …)` sans accord :
   `{"statut":"lancee","voixPayee":true}` → lancé à 0 €, aucun accord demandé, voix « reprise » transmise.
2. Moteur — `fabriquer(true, BASE)` (voix lue « deu vi »), puis même fiche, `voixPayee` = `voixPayeeDuTravail(v1)`, drapeau absent :
   `{"statut":"termine","lecturesVoix":1}` → la voix est RELUE (donc payée par `avantLecture: verifierEtReserver`).
   Témoin, même commande avec `prononciations: true` : `lecturesVoix: 0` (reprise effective). La relecture vient donc bien de l'écart de prononciations.
3. Le brouillon (`etatBrouillon`, l.538) appelle `voixDejaPayee` de la même façon : il affichera « réutilisée », 0 €.

Correction attendue : ne plus court-circuiter sur `undefined` — comparer toujours le texte que la voix payée a lu (`prononciationsDeLaVoixPayee(version)`) au texte que le moteur lira à ce lancement (`prononciations ?? []`), aux deux appels (l.538 et l.1426, ou dans `voixDejaPayee` directement). Le comportement d'avant la branche reste identique pour toutes les voix payées sans drapeau (liste vide des deux côtés). Test à ajouter dans `tests/tableau/prononciations-branchees-v20l.test.ts` : voix payée drapeau allumé, réglage éteint ⇒ `accord-requis`, phrase « relue », prix = `estimerFabrication(fiche, tarif, [])`, `voixPayee` absente ; et brouillon `voix: "relue"`, `coutVoixCentimes > 0`.

## Le reste : vérifié et correct

- Drapeau strict : moteur (`index.ts:421`) et service ne l'allument que sur `=== true` ; lecture du réglage en échec ⇒ éteint (`.catch(() => false)`) ; une seule lecture du réglage par lancement, réutilisée pour le prix et pour le drapeau figé.
- Prix = montant réservé par le moteur, drapeau allumé, y compris avec une prononciation à portée : la distribution réécrite (`distributionDuTableau`, lecture seule) est calculée AVANT le prix et réutilisée pour la commande ; `fabrication.ts:387` calcule `commande.prononciations` avec la même portée (`distribution[0]`).
- Relecture fraîche des `entrees` juste avant l'écriture : plus d'écrasement d'une écriture concurrente ; testé.
- Données : aucune suppression, aucune exposition ; seules des entrées de vidéo sont écrites (drapeau). Aucune garde de test affaiblie (inventaire : +1 constante éteinte avec motif exact ; +1 exclusion motivée qui répare un rouge de master).
- Chaque comportement ajouté a un test au nom explicite, SAUF le cas ci-dessus (drapeau éteint après une voix payée avec prononciations).

## Tests lancés (clone `/tmp/claude-1001/studio`, dépendances `pnpm install --frozen-lockfile`)

- `npx vitest run tests/tableau/prononciations-branchees-v20l.test.ts tests/usine/interrupteurs-inventaire.test.ts tests/usine/allumer-inv-groupe-v21p.test.ts` : **3 fichiers, 56/56 verts**.
- `npx vitest run tests/tableau tests/usine tests/cas-concret/fabriquer` (le filtre `tests/usine` attrape aussi `tests/usine-*.test.ts`) : **270 fichiers verts, 4520 tests verts, 42 sautés, 2 rouges** — les 2 rouges sont dans `tests/usine-comite-affichage.test.ts`, fichier non touché, **rouges à l'identique sur `origin/master`** (hérités).
- `NODE_OPTIONS=--max-old-space-size=7000 npx tsc --noEmit -p .` : 157 erreurs sur la branche, 157 sur la base de fusion (`remotion` absent, `RouteContext`/`LayoutProps`, etc. : environnement) ; le diff trié ne montre que l'ordre d'affichage d'unions dans deux messages de `tests/image-video/*` : **aucune erreur neuve**, aucune dans les fichiers touchés.

## Mutations (worktree séparé, remises à zéro après chacune)

| #   | Mutation                                                                                                     | Résultat                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | `tableau-creation.ts:1251` `memeTexteDit && memeVoix` → `memeTexteDit` (réutilisation sans comparer la voix) | **ROUGE** : 2 tests (« une voix payée sans prononciations n'est pas réutilisée… », « le brouillon affiche le prix et l'état de voix… ») |
| M2  | `tableau-creation.ts:1428` prix avec `[]` au lieu de `prononciationsCourantes`                               | **ROUGE** : 2 tests (« prix au lancement = montant réservé par le moteur », « …portée (distribution réécrite) »)                        |
| M3  | `index.ts:421` `?.prononciations === true` → `!= null` (drapeau non strict)                                  | **ROUGE** : 1 test (« (d) drapeau autre que true exact… »)                                                                              |
| M4  | `tableau-creation.ts:558` `coutVoixDe` du brouillon sans `prononciationsCourantes`                           | **ROUGE** : 1 test (« le brouillon affiche le prix… ») — la lacune du verdict 33304ed8 est comblée                                      |

Les trois mutations exigées rougissent. Mais le défaut ci-dessus n'est rattrapé par aucun test : le code actuel l'EST déjà, et la suite reste verte.

## Hors périmètre (sans incidence sur ce verdict)

- `tests/usine-comite-affichage.test.ts` : 2 rouges hérités de master.
