VERDICT A CORRIGER sha=33304ed8 (AUDIT) : src/services/tableau-creation.ts:535-558 (etatBrouillon : prix de la voix affiché et état « réutilisée » annoncés avec les prononciations) n'a aucun test — mes mutations M4 (l.558, `coutVoixDe` sans `prononciationsCourantes`) et M5 (l.538, `voixDejaPayee` sans la liste) restent VERTES sur 14 + 124 tests ; ajouter dans tests/tableau/prononciations-branchees-v20l.test.ts un test « le brouillon affiche le prix et l'état de voix que la fabrication réclamera, prononciations allumées » qui fasse rougir ces deux mutations.

# Audit argent, sécurité, données — studio-axion-ia-public, branche video/S2-16-c-v20l

- Tête vérifiée : `33304ed88cc62419b12b2957f3ed54bf22f57aa0` (attendu 33304ed8 : conforme, tête inchangée).
- Base de comparaison : `origin/master` = `7c182e83`, base de fusion `e5c2c574`.
- Dépendances : `pnpm install --frozen-lockfile` (magasin pnpm local, celui par défaut était en lecture seule). Lockfile non modifié par la branche.
- Le code du Studio n'a pas été modifié (mutations remises à zéro après chaque passe, `git status` propre).

## 1. Périmètre du diff (5 fichiers, +431 / −20)

| Fichier                                                                 | Rôle                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/moteurs/montage-tableau/index.ts` (+2/−1)                          | le moteur passe `commande.prononciations` à la voix seulement si `entrees.tableau.prononciations === true` (exact) et si les outils n'en fournissent pas déjà                                                                                                                      |
| `src/services/tableau-creation.ts` (+81/−20)                            | réglage `tableau.prononciations` (éteint par défaut, seul `true` allume), lu UNE fois avant le prix et figé dans les entrées ; prix et réutilisation de la voix calculés avec la liste et la distribution que la commande utilisera ; relecture des entrées juste avant l'écriture |
| `tests/tableau/prononciations-branchees-v20l.test.ts` (nouveau, 360 l.) | 14 tests                                                                                                                                                                                                                                                                           |
| `tests/usine/inventaire/tableau.test.ts`                                | ajoute la constante `tableau.prononciations` (éteint), compte 4 → 5                                                                                                                                                                                                                |
| `tests/usine/inventaire/divers.test.ts`                                 | ajoute l'exclusion `services/epingles/inserer-epingle.ts` (`memoire`), compte 1 → 2                                                                                                                                                                                                |

- Aucun fichier touché sous `.github/**`, `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret, aucune donnée de personne ajoutée ni supprimée, aucun appel réel (doubles, dépôts mémoire, 0 €).
- Cohérence avec le nom de la branche : oui, sauf `divers.test.ts`, qui est HORS SUJET (épingles Pinterest). Il répare cependant un rouge hérité : sur `origin/master`, le test `tests/usine/interrupteurs-inventaire.test.ts` (« recensement : chaque appel lireParametre… ») est ROUGE à cause de `inserer-epingle.ts` (#1856) ; sur la branche il est vert. C'est acceptable, mais risque de conflit si master le répare de son côté. À signaler dans la PR.
- Aucune garde de test affaiblie : les deux fichiers d'inventaire AJOUTENT des lignes (la constante est déclarée `eteint`, avec un motif qui exige `=== true` et `.catch(() => false)`).

## 2. Argent : plafond écrit et refus AVANT l'appel

- Prix annoncé (`fabriquerVideoTableau`, l.1415-1431) : le réglage est lu une fois ; la distribution réécrite (`distributionDuTableau`) est désormais calculée AVANT le prix et la même valeur est écrite dans la commande ; `estimerFabrication` reçoit la liste `prononciationsActives` de cette distribution. Refus `accord-requis` si `accord < montant`, AVANT `lancer`. Correct : avant le patch, le prix ignorait les prononciations et la portée (21 c annoncés, 26 c réservés).
- Réutilisation d'une voix déjà payée (`voixDejaPayee`) : avec le drapeau allumé, la voix n'est reprise à 0 € que si le texte lu par le moteur (prononciations substituées des deux côtés, celles de la commande d'origine seulement si son drapeau était figé) est identique. Sinon : relue et payée, avec accord. Drapeau éteint : comparaison d'avant, inchangée.
- Moteur : `verifierEtReserver(estimation)` reste appelé juste avant la lecture de la voix (`fabriquer.ts:929`), avec le même `estimerFabrication(..., prononciations)` que le prix annoncé.
- Réserve (non bloquante, antérieure au diff) : `lancerCommun` (`src/services/fabrication.ts:387`) relit la base de prononciations au moment de construire la commande. Une prononciation ajoutée entre le prix et la construction de la commande ferait réserver plus que l'accord ; la réservation du moteur passe par `verifierEtReserverSelonOrigine` avec le montant estimé comme confirmation, pas l'accord de Will. Fenêtre courte, pas introduite ici, mais à noter.

## 3. Tests lancés

- `npx vitest run tests/tableau/prononciations-branchees-v20l.test.ts tests/usine/inventaire` : 13 fichiers, 302 tests, tous verts.
- `tests/usine/interrupteurs-inventaire.test.ts` + 71 fichiers de tests qui importent `tableau-creation` ou `montage-tableau` : 72 fichiers, 993 réussis, 13 ignorés, 1 ROUGE : `tests/rendu-garde/garde.test.ts` > « composition figée : UNE nouvelle demande… » (`expected 'termine' to be 'echec'`). **Rouge hérité** : il échoue de la même façon sur `origin/master` (vérifié dans un worktree de master). Ce n'est pas une régression du diff.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=10240`, sinon dépassement de mémoire) : 157 erreurs sur la branche, 157 sur master, listes identiques (modules `remotion` absents dans `docs/**/prototypes`). **Aucune erreur neuve.**

## 4. Mutations (à moi, remises à zéro après chaque passe)

| #   | Mutation                                                                                                 | Résultat                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| M1  | `tableau-creation.ts:1428` : prix calculé avec `[]` au lieu de `prononciationsCourantes`                 | ROUGE (2 tests : « prix au lancement = montant réservé… », « …portée (distribution réécrite) ») ✅ |
| M2  | `voixDejaPayee` : `memeVoix = true`                                                                      | ROUGE (« une voix payée sans prononciations n'est pas réutilisée… ») ✅                            |
| M3  | `montage-tableau/index.ts:421` : drapeau évalué en truthy au lieu de `=== true`                          | ROUGE (« (d) drapeau autre que true exact… ») ✅                                                   |
| M4  | `tableau-creation.ts:558` : `coutVoixDe` sans `prononciationsCourantes` (prix affiché dans le brouillon) | **VERT** (14 tests de la branche + 124 tests de 9 fichiers qui lisent l'état du brouillon) ❌      |
| M5  | `tableau-creation.ts:538` : `voixDejaPayee` du brouillon sans la liste (état « réutilisée » affiché)     | **VERT** (mêmes suites) ❌                                                                         |

## 5. Ce qui manque pour un OK

Le comportement ajouté dans `etatBrouillon` (l.531-538 et l.558) n'a aucun test dont le nom dit la promesse. C'est le prix et l'état de voix qu'on montre à Will avant qu'il confirme. Le serveur refuse bien avant l'appel si l'accord est trop bas, donc pas de fuite d'argent, mais l'écran peut afficher « voix réutilisée, 0 € » ou un prix plus bas que celui qui sera réclamé, et aucun test ne le garde. À faire :

1. Un test « prononciations allumées : le prix affiché par le brouillon (`coutVoixCentimes`) égale le prix réclamé par `fabriquerVideoTableau` » (fait rougir M4).
2. Un test « prononciations allumées après une voix payée sans elles : le brouillon annonce `voix: "relue"`, pas `"reutilisee"` » (fait rougir M5).
3. Dans la PR, dire pourquoi `tests/usine/inventaire/divers.test.ts` (épingles) est touché : rouge hérité de master (#1856).
