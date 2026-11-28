VERDICT A CORRIGER sha=594918c0 (AUDIT) : src/services/tableau-creation.ts:1398 et :1440, `aJour` (dont les entrées, où vit le brouillon) est désormais lu AVANT `deposerFiche` (:1411) et `enregistrerScriptDuBrouillon` (:1416), puis réécrit tel quel à :1440. Une écriture faite entre-temps est EFFACÉE (perte de données prouvée par une sonde : verte sur master, rouge sur la branche). À faire : garder `distribution` calculée avant le prix (c'est le correctif du prix, juste), mais relire la vidéo juste avant :1440 (`const fraiche = (await depots().videos.obtenir(video.id))!; … entrees: { ...fraiche.entrees, [ENTREE_TABLEAU]: entreesTableau }`) et ajouter un test « une écriture des entrées pendant le dépôt de la fiche n'est pas perdue ».

Tête vérifiée : `594918c01f5eee6ddd05828e981c4b1b30dfb830` (origin/video/S2-16-c-v20l), donc pas de « TÊTE CHANGÉE ».

## Périmètre du diff (`origin/master...origin/video/S2-16-c-v20l`)

4 fichiers, +299/−5, cohérents avec le nom de la branche (base de prononciation appliquée au tableau, sous drapeau) :

- `src/moteurs/montage-tableau/index.ts` (+2/−1)
- `src/services/tableau-creation.ts` (+18/−3)
- `tests/tableau/prononciations-branchees-v20l.test.ts` (+276, nouveau)
- `tests/usine/inventaire/tableau.test.ts` (+2/−1 : interrupteur `tableau.prononciations` inventorié « éteint », constantes 4 → 5)

Aucun fichier sous `.github/**`, `deploiement/**` ou `outils/gardes/**`. `scripts/echecs-connus.json` n'est pas touché. Aucun secret. Aucune garde de test affaiblie : l'inventaire ajoute une entrée et le compteur suit.

## Argent (chemin payant : lecture de la voix)

- Le réglage `tableau.prononciations` est éteint par défaut : seul `true` exact l'allume, et une lecture en échec le laisse éteint. Il est lu UNE fois et la même valeur sert au prix et au drapeau figé.
- Le prix annoncé applique maintenant la même liste et la même portée (`prononciationsActives` sur la distribution réécrite) que la commande du moteur (`fabrication.ts:387`). Avant, un prix de 21 centimes pouvait être annoncé pour 26 réclamés.
- Le refus vient AVANT l'appel, à deux niveaux :
  1. `accord < montant` → `accord-requis` (le montant est recalculé à la confirmation) ;
  2. dans le moteur, `verifierEtReserver(estimation)` (`tableau-outils.ts:199`) est appelé par `avantLecture`, juste avant la lecture payante (`fabriquer.ts:904/929`).
- Moteur : la liste n'est passée que si `entrees.tableau.prononciations === true` ET que la liste n'est pas vide ; des outils qui fournissent déjà leur liste l'emportent.

## Données

- 🔴 **Régression (motif du verdict).** Sur master, `aJour` était relu juste avant l'écriture `videos.modifier(…, { distribution, entrees: { ...aJour.entrees, … } })`. Sur la branche, il est lu avant le prix (:1398). Entre les deux, il y a l'envoi réseau de la fiche au stockage, `enregistrerScriptDuBrouillon`, la liste des prononciations et le réglage des lectures. Le brouillon du tableau (versions de la fiche, case « déjà vu », tâche) est rangé dans `video.entrees` : toute écriture concurrente pendant cette fenêtre est écrasée par l'instantané périmé.
- Sonde (fichier temporaire, retiré, rien n'est poussé sur le Studio) : `deposerFiche` écrit `entrees.sonde` pendant le lancement, puis on vérifie qu'elle est encore là après :
  - **master** : `1 passed`
  - **branche 594918c0** : `AssertionError: expected undefined to be 'ecrite-pendant-le-depot'`
- Le reste est sans risque : aucune suppression, aucune exposition. `scriptId`, posé par `enregistrerScriptDuBrouillon`, n'est pas écrasé, car `modifier` est partiel.

## Tests lancés

- `npx vitest run tests/tableau/prononciations-branchees-v20l.test.ts tests/usine/inventaire/` → **13 fichiers, 299 tests verts**. Les 11 tests de la branche portent des noms qui disent la promesse : (a)–(i), le prix = la réservation du moteur, la portée lue sur la distribution réécrite.
- `tests/usine/interrupteurs-inventaire.test.ts` (consommateur de l'inventaire) : inclus et vert.
- `npx tsc --noEmit -p .` (heap 8 Go ; avec le tas par défaut, tsc meurt en OOM) : **aucune erreur neuve**.
  - Branche : 188 lignes d'erreur. `origin/master` actuel : 193.
  - Toutes viennent de l'environnement : `remotion` et `@remotion/renderer` absents, `RouteContext` et `LayoutProps` (typegen Next) non générés, plus des dérives de master postérieures à la base de la branche.
  - Aucune erreur dans les 4 fichiers touchés.
- `pnpm install --frozen-lockfile` sur le Studio : OK.

## Mutations (toutes rougissent, puis sont annulées par `git checkout -- src`)

| # | Mutation | Test rouge |
|---|----------|------------|
| M1 | prix calculé sans la base (`false ? prononciationsActives…`) | « prix au lancement = montant réservé par le moteur » + « prix annoncé = montant réclamé … portée » |
| M2 | moteur : drapeau truthy au lieu de `=== true` | (d) « drapeau autre que true exact … éteint » |
| M3 | prix : portée ignorée (`prononciationsActives(liste, {})`) | « prix annoncé = montant réclamé … (distribution réécrite) » |
| M4 | lecture du réglage en échec = allumé (`.catch(() => true)`) | (h) « lecture du réglage en échec : éteint » |

Aucune de ces mutations ne détecte la perte d'écriture ci-dessus : le test demandé dans la première ligne comble ce trou.

## Remarque hors verdict

- Le moteur relit `entrees.tableau.prononciations` par un transtypage, alors que `lireEntreesTableau` est déjà disponible (`entrees`). C'est cosmétique.
