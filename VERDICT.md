12617162 (#4124 `claude/appel-fondations`, delta 559f040e..12617162, tête relue) : BON AVEC RÉSERVES

Relecture seule, rien poussé sur la PR. Tests rejoués sur la tête de #4132, qui contient ce delta à l'identique (`git diff 12617162 42e8f7fa` vide sur ces fichiers).

## Constats précédents
Verdict Sonnet :
1. SIREN vide + SIRET rempli : **corrigé**. `option-appel.ts:77` cherche `OR [{siren}, {siret startsWith siren}]`, et le filtre « autre apporteur » passe en `AND [{OR…}]` (`:80`) pour ne pas écraser l'`OR`. Tests unitaire (`option-appel.spec.ts`) et Postgres réel (« seul le SIRET renseigné occupe quand même la place »).
2. P2002 d'une autre table : **corrigé**. `option-appel.ts:149-156` exige `modelName` absent ou `TeamMemberDemande` pour le repli « colonne siret seule ». Test dans « autre unicité… : null ».
3. Client sans délégué : **corrigé dans les types**. `DbOptionAppel.teamMemberDemande` obligatoire (`option-appel.ts:34`), `occupation.ts:30`, `file-attente.ts`, `reponse-presentation.ts:202`, `prise-en-charge-societe.ts:85`. Test Postgres « la lecture passe par tx » (option posée dans la transaction non validée : vue par `tx`, pas par le client global).
4. 40P01 : test d'épuisement ajouté (rejoué 3 fois puis `ConflitSerialisationError`). **Non traité** : la question « aucun appelant ne met un e-mail ou un job en file dans le rappel » n'a pas de réponse dans le delta et je ne l'ai pas revérifiée.
5. Fenêtre app/worker : sans objet (migration déjà sur main).
6. `take: 100` sans `orderBy` : inchangé, sans importance.
Verdict Opus (bloquant) : **corrigé**. `prendreEnChargeDansTx` (`prise-en-charge-societe.ts:140-170`) : `maintenant` pour tous les contrôles, `options.enregistreeAt` (défaut `maintenant`) seul écrit, `finReservation(enregistreeAt)`. Test à deux heures distinctes + cas sans option. Remarque 3 (type) et 4 (modelName) corrigées. Remarque 2 (prolongation de la Société qui ignore l'option) : **toujours ouverte**, à trancher avec l'écrivain.

## Nouveau défaut ?
Aucun bloquant. Une réserve à mesurer, non prouvée sur volume : l'`OR` avec `siret LIKE 'siren%'` (colonne `char(14)`, index partiel `une_option_par_siret`) ne peut sans doute pas s'appuyer sur un index btree à collation par défaut ; le plan sur table vide est un parcours séquentiel. Avec un `OR`, une seule branche non indexable suffit à imposer le parcours de toute la table. Sous Serializable, cela élargit l'ensemble lu (verrou de prédicat sur la relation) et peut multiplier les 40001 (absorbés par la relance). À regarder avec `EXPLAIN` sur une base volumineuse avant d'allumer un écrivain ; sinon écrire l'écrivain pour poser toujours `siren`.

## Preuves
- `tsc --noEmit` (tête 42e8f7fa) : 0 erreur.
- Vitest `src/features/apporteurs-reseau` + `src/server/equipe/demandes` : 558 fichiers, 7 168 verts (3 sautés, 7 à faire).
- Postgres 16 réel (pgvector, 434 migrations) : `option-appel-postgres.spec.ts` 11/11.
- Mutations (annulées) :
  1. `enregistreeAt` ignoré : le test « deux heures » rougit.
  2. contrôle `modelName` retiré : « autre unicité… : null » rougit.
  3. `OR` siren/siret remplacé par `siren` seul : test Postgres « seul le SIRET » rougit.
