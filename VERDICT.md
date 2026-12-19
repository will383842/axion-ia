559f040e713d857d39079373ba4c3470b78ed80d (#4124, tête relue) : BON AVEC RÉSERVES

## Portée
Delta contre main (10 fichiers). Colonnes et index lus existent déjà sur main (migration #4042 `20261218100000_demandes_appel_reel`, colonne `regime` de `20261216230000`). Tests ciblés exécutés : `option-appel`, `option-appel-branchements`, `occupation*` : 29 verts. Le test Postgres `option-appel-postgres.spec.ts` n'a pas pu tourner (pas de base ici).

## Comportement actuel inchangé : oui, sous réserve
Aucune ligne `regime='appel_v4'` n'existe : `optionAppelOccupe` rend `false` après une lecture, donc `perimetreOccupe`, `refusBienRecu`, `occupeeParUnAutre`, `entrepriseLibre` gardent leurs résultats. `prendreEnCharge` est refactoré en `prendreEnChargeDansTx` à l'identique (verrou puis mêmes refus puis même écriture). Les lectures d'établissements/réservations passent désormais par le client de la transaction quand il l'offre (avant : toujours le client global) : plus correct, mais c'est le seul vrai changement de comportement.

## Constats
1. **`src/features/apporteurs-reseau/option-appel.ts:60-72`** : la requête filtre sur la colonne `siren`. Une ligne en option dont `siren` serait vide mais `siret` rempli (l'index unique ne regarde que `siret`) n'occuperait rien. Scénario : un futur écrivain qui n'alimente que `siret`. Correctif : `OR [{siren}, {siret: {startsWith: siren}}]`, ou exiger que l'écrivain pose toujours les deux ; ajouter le test.
2. **`option-appel.ts:148`** : repli « une seule colonne `siret` => option_occupee ». `meta.modelName` est lu dans le type mais jamais comparé : un P2002 sur une autre table qui a une colonne `siret` unique serait pris pour « option occupée » (refus neutre à tort). Correctif : exiger `modelName === "TeamMemberDemande"` pour ce repli.
3. **`occupation.ts` `perimetreOccupe`** : une lecture de plus par appel, sur toutes les voies d'occupation (saisie apporteur, file d'attente, prise en charge). Index `siren` présent, volume faible ; à surveiller, pas bloquant. Sans le délégué `teamMemberDemande` (doubles de test), le résultat est `false` silencieusement : un oubli de client dans une future transaction passerait en « libre ». Test manquant : une transaction réelle qui prouve que la lecture passe par `tx`.
4. **`serialisation.ts`** : le rejeu s'étend à 40P01 (interblocage). Sûr si le corps rejoué n'a aucun effet hors transaction. Les appelants sont `garde-clic.ts`, `presentations.ts`, `prise-en-charge-societe.ts`, `affectation-forcee.ts` ; à confirmer qu'aucun ne met un e-mail ou un job en file dans le rappel. Test manquant : 40P01 rejoué N fois puis `ConflitSerialisationError`.
5. **Fenêtre app/worker** : le worker peut exécuter ce code avant que l'app ait migré, mais la migration est déjà sur main (#4042) : pas de risque de colonne absente tant que #4042 est en ligne. À vérifier sur la prod avant fusion (`prisma migrate status`).
6. `take: 100` sans `orderBy` : sans importance tant qu'il y a un index par siret.

## Tests manquants
Cas SIREN vide + SIRET rempli ; P2002 d'une autre table avec colonne `siret` ; 40P01 ; transaction réelle (Postgres) pour `lireEtablissements` via `tx`.
