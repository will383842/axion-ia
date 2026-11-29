VERDICT OK sha=2de87eb0 (AUDIT) — 5 fichiers (src/services/tableau-creation.ts, src/moteurs/montage-tableau/index.ts, 3 tests) ; vitest 3 fichiers touchés 65/65 + interrupteurs-inventaire 24/24 ; tsc 157=157 erreurs (aucune neuve) ; 3 mutations → 3 rouges (2, 3 et 4 tests)

# Audit argent / sécurité / données — S2-16-c-v20l (Studio, lecture seule)

- Tête vérifiée : `origin/video/S2-16-c-v20l` = `2de87eb0c7acc6f27154c1de412b19a786fb6a19` (tête inchangée).
- Base de fusion : `e5c2c574`. `origin/master` a avancé depuis (`d87c4d1d`) : la branche est en retard sur master, sans conflit sur ces fichiers à la lecture.
- Dépendances : `pnpm install --frozen-lockfile` (magasin local, `--ignore-scripts` : le magasin par défaut est en lecture seule).

## Diff (`git diff --stat origin/master...origin/video/S2-16-c-v20l`)

| Fichier                                                         | +/- |
| --------------------------------------------------------------- | --- |
| `src/moteurs/montage-tableau/index.ts`                          | 4   |
| `src/services/tableau-creation.ts`                              | 84  |
| `tests/tableau/prononciations-branchees-v20l.test.ts` (nouveau) | 441 |
| `tests/usine/inventaire/divers.test.ts`                         | 3   |
| `tests/usine/inventaire/tableau.test.ts`                        | 3   |

Petit diff, cohérent avec le nom de la branche (la base de prononciation appliquée au tableau, sous drapeau figé au lancement, éteint par défaut).
Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret.

**Une ligne hors du thème, justifiée** : `divers.test.ts` ajoute l'exclusion `services/epingles/inserer-epingle.ts:PREFIXE_PLAN_INSERTION + s.cle` (« memoire »).
J'ai vérifié qu'elle répare un rouge hérité : sur `origin/master`, `tests/usine/interrupteurs-inventaire.test.ts` échoue (1 échec sur 24, « recensement : chaque appel lireParametre de src/** est en table ou exclu »). Sur la branche, il passe 24/24.
Effet de bord : si master corrige ce rouge de son côté, il faudra garder une seule entrée au moment de la fusion.

## Argent : plafond écrit et refus AVANT l'appel payant

- Le prix (`fabriquerVideoTableau`) est désormais calculé sur le texte que la voix lira vraiment : `estimerFabrication(fiche, tarif, prononciationsCourantes, …)`. Cette liste est la même que celle de la commande (même `prononciationsActives`, même distribution réécrite, lue AVANT le prix).
- Le réglage `tableau.prononciations` est lu une seule fois. La même valeur sert au prix et au drapeau figé dans les entrées. Seul `true` exact allume, une lecture en échec éteint.
- Le refus est toujours en place : `montant > 0 && accord < montant` → `accord-requis`, avant `lancer`. Côté moteur, `budget.verifierEtReserver(estimation)` est appelé dans `avantLecture`, juste avant la lecture payante (`montage-tableau/fabriquer.ts:904,929`), avec les prononciations de la commande.
- Réutilisation d'une voix déjà payée (`voixDejaPayee`) : elle n'a lieu que si le texte dit ET le texte avec prononciations sont identiques. Une voix payée sans prononciations n'est donc pas reprise à 0 € quand le drapeau est allumé, et inversement.
- Drapeau éteint (défaut) : la liste est vide, le prix et la réutilisation se comportent comme avant. Un test le prouve (« Drapeau absent ou faux : … le prix est inchangé »).
- Risque résiduel, mineur : la base de prononciation peut changer entre le prix et la construction de la commande. Dans ce cas, le moteur reste borné par `verifierEtReserver` contre l'accord : il refuse avant l'appel, sans payer.

## Données / sécurité

- Aucune suppression de donnée de personne, aucune exposition, aucun secret.
- Correction d'un écrasement : l'écriture des entrées repart d'une vidéo relue juste avant `modifier` (`fraiche.entrees`) et non plus de la lecture faite avant le prix. Testé par « une écriture des entrées pendant le dépôt de la fiche n'est pas perdue ».
- Aucune garde de test affaiblie. Les inventaires gagnent une entrée chacun (`constantes` 4→5 avec motif strict `=== true`, `parExpression` 1→2), rien n'est retiré.

## Tests lancés

- `npx vitest run tests/tableau/prononciations-branchees-v20l.test.ts tests/usine/inventaire/divers.test.ts tests/usine/inventaire/tableau.test.ts` → 3 fichiers, **65/65**.
- `npx vitest run tests/usine/interrupteurs-inventaire.test.ts` → **24/24** (master : 23/24).
- `npx tsc --noEmit -p .` (`--max-old-space-size=12000`) : **157 erreurs sur la branche, 157 sur la base de fusion**. Les listes triées sont identiques, à deux lignes près dont seul l'ordre d'affichage des unions diffère. Elles sont toutes antérieures (module `remotion` absent, `RouteContext`/`LayoutProps` non générés). Aucune ne porte sur les fichiers touchés.

Chaque comportement ajouté a un test dont le nom dit la promesse : (a)–(i), écriture concurrente, prix = montant réservé, portée de la distribution réécrite, réutilisation dans les deux sens, réutilisation à 0 € si les deux côtés sont identiques, prix et état de la voix affichés dans le brouillon.

## Mutations (les miennes ; chacune restaurée après coup)

| #   | Mutation                                                                                   | Résultat                                                                                        |
| --- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| M1  | moteur : `…[ENTREE_TABLEAU]?.prononciations === true` retiré (base appliquée sans drapeau) | **ROUGE** 2 tests : (a), (e)                                                                    |
| M2  | prix au lancement : `prononciationsCourantes` → `[]`                                       | **ROUGE** 3 tests : prix = montant réservé, portée réécrite (prix), portée réécrite (brouillon) |
| M3  | `voixDejaPayee` : `memeTexteDit && memeVoix` → `memeTexteDit`                              | **ROUGE** 4 tests : réutilisation dans les deux sens, deux tests du brouillon                   |

Après les mutations, `git status` du Studio est propre : le code du Studio n'a pas été modifié.
