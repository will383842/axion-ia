BON

# REL-AU6 — relecture données, sécurité, contrat entre projets

PR #4531, commit `2551f831`, comparée à `origin/main`. Aucun conflit de fusion. Code non modifié.

## Bloquants

Aucun.

## Vérifications

1. **Base** : aucune migration, aucun changement de schéma Prisma, aucune suppression. Seul ajout : lecture de la colonne existante `journeeIa` (`src/server/partners-sync/producteurs/devis.ts:112`).
2. **Import du moteur** : modules purs. `payloads.ts` chargé avec les variables du build (stubs) : aucune connexion réseau ouverte, ni base ni Redis.
3. **Canal éteint** : le verrou reste en tête des points d'entrée. Le nouveau test couvre cinq valeurs du drapeau (ni lecture, ni file, ni réseau) et a un contre-témoin canal allumé.
4. **Format** : ancien et nouveau code comparés sur 11 664 devis fictifs (activité, quantité, prix, durée, Journée IA, récurrent). Mêmes clés, même ordre, mêmes valeurs hors commission ; 0 faute contre `contracts.v3.json`. `motifBlocage` reste `a_qualifier` ou `null`, `statut` reste `calculee` ou `bloquee`. Aucun cas bloqué avant n'est calculé maintenant.
5. **Données personnelles** : rien d'ajouté. La ligne brute et `journeeIa` sont passées au calcul mais ne sortent pas dans l'événement (vérifié avec un champ libre témoin).
6. **Dépendances** : pas de cycle, le moteur n'importe rien de `src/server`. Les deux cliquets passent.
7. **Tests rouges sans le correctif** : 11 échecs avec les trois fichiers de `main`. Le test du canal éteint passe aussi sur `main` : il protège un comportement déjà correct, il ne prouve pas le correctif.

## Secondaires (à traiter avant d'ouvrir le canal)

- `src/server/partners/commission.ts:125` : `GRILLE_VERSION` ne change pas alors que la règle de calcul change. Deux montants différents peuvent donc porter la même version. Sans effet tant que rien n'a été émis. Correction : inclure une version de la règle dans l'empreinte et republier la grille (à décider avec Partners).
- `src/server/partners-sync/grille/commissions.v4.json` : la grille publiée annonce toujours un taux pour l'accompagnement individuel et un forfait pour la formation de 3 jours, que l'événement envoie désormais « à qualifier ». Partners doit suivre le verdict de l'événement, pas recalculer depuis la grille.
- `src/server/partners/commission.ts:243` : une ligne récurrente part avec `commissionId` nul, alors que l'identifiant est connu et que les autres blocages le portent. Permis par le contrat, mais moins lisible côté Partners.
- `src/server/partners/contrat/fixtures.v3.json` : l'exemple `devis.signe` est calculé alors que son prix de référence est nul ; le code le bloque. Écart déjà présent sur `main`. À régénérer avec `pnpm partners:fixtures` (demande la base locale) et une offre qui a un prix public.

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- Vitest `src/server/partners`, `src/server/partners-sync` et concordance avec le moteur : 24 fichiers, 401 tests verts.
- `tsc --noEmit` : OK. ESLint et Prettier sur les 7 fichiers : OK.
- `partners:inertie`, `partners:cliquet-ecrivains` : OK.
- Non joués : tests d'intégration Postgres, E2E, build Next complet, `partners:fixtures --verifier`.
- La CI du commit relu est annulée ou sautée (PR en brouillon) : elle doit passer en entier avant fusion.
- Le code du projet Axion Partners n'a pas été lu : le contrat est vérifié contre le schéma présent dans ce dépôt.
