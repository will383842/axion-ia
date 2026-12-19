559f040e713d857d39079373ba4c3470b78ed80d — À CORRIGER

# Relecture Opus de la PR #4124 « fondations de l'option d'appel, sans effet visible »

Relecture seule : aucun fichier de la PR modifié. Un commit sur `main`, 10 fichiers (6 de code, 4 de test).

Un seul point bloquant, latent (rien ne l'appelle encore) mais demandé explicitement : l'heure du contrôle et l'heure enregistrée sont confondues dans `prendreEnChargeDansTx`. Le reste est tenu.

## Points demandés

| Point | État | Où |
| --- | --- | --- |
| 40P01 relancé, même enveloppé dans P2010 ; P2002 jamais | **Tenu** : P2034, ou P2010 avec `meta.code` 40001 ou 40P01 ; tout autre code (dont P2002) remonte tel quel. Vérifié sur Postgres 16 réel (deux verrous croisés) | `src/features/apporteurs-reseau/serialisation.ts:23-28` |
| Tout lu avec `tx` | **Tenu** sur le périmètre de la PR : `optionAppelOccupe` lit par le client reçu ; `lireAutresOccupants` lit désormais établissements et réservations par `tx` ; « Bien reçu » lit les établissements par `tx`. Exception déclarée par la PR : `affectation-forcee.ts` (fichier d'une autre PR) | `option-appel.ts:70-82`, `occupation.ts:108-122`, `reponse-presentation.ts:219-221`, `garde-occupation.ts:31-36` |
| Ordre des verrous : SIREN puis demande | **Tenu** : SIREN nettoyés, dédoublonnés, triés, puis la demande ; même clé SIREN que les sept écrivains existants ; refus franc si rien à verrouiller. Aucun verrou de demande n'existe ailleurs dans le dépôt, donc aucun ordre inverse possible aujourd'hui | `option-appel.ts:108-124` |
| `optionAppelOccupe` branché partout où l'occupation compte | **Tenu** pour les gardes qui disent « libre » ou attribuent : `perimetreOccupe` (donc file d'attente et prise en charge de la Société), entreprise libre, « Bien reçu », garde de l'offre. Voir la remarque 2 pour la prolongation de la Société | `occupation.ts:138-149`, `entreprise-libre.ts:30-32`, `reponse-presentation.ts:247-257`, `garde-occupation.ts:47-56` |
| Heure du contrôle distincte de l'heure enregistrée dans `prendreEnChargeDansTx` | **NON tenu** (constat 1) | `prise-en-charge-societe.ts:139-168` |
| Aucun changement tant qu'il n'existe aucune ligne `appel_v4` | **Tenu** pour le résultat : chaque branchement ajoute une lecture qui rend `false` sans ligne ; `prendreEnCharge` garde sa signature et son comportement. Effets de bord mineurs : remarque 1 | — |

## Constat bloquant

1. `src/features/apporteurs-reseau/prise-en-charge-societe.ts:139-168` — un seul paramètre `maintenant` sert à la fois au contrôle d'occupation (`perimetreOccupe`, ligne 150 ; délai du premier rang, ligne 155) et à l'écriture (`enregistreeAt` et `reserveeJusquAt`, lignes 161-162).
   - Scénario : l'écrivain qui clôt une demande voudra enregistrer la prise en charge à une heure déclarée (l'heure de l'appel, antérieure au clic). S'il passe cette heure, le contrôle se fait dans le passé : une réservation ou un délai de premier rang ouvert entre l'heure déclarée et maintenant n'est pas vu, et la protection de la Société finit plus tôt que prévu. S'il passe l'heure réelle, l'heure déclarée est perdue. Aucune des deux options n'est juste.
   - Correctif : ajouter `options.enregistreeAt?: Date` (par défaut `maintenant`) ; garder `maintenant` pour tous les contrôles ; écrire `enregistreeAt` et `finReservation(enregistreeAt)` (ou trancher explicitement laquelle des deux heures fixe la fin de réservation). Un test unitaire qui passe deux heures différentes et vérifie que le contrôle lit l'une et l'écriture l'autre.

## Remarques (sans blocage)

1. Dans les transactions Serializable de prise en charge et de « Bien reçu », la lecture supplémentaire de `team_member_demandes` (par l'index `siren`) élargit l'ensemble lu : une écriture concurrente sur une demande du même SIREN peut désormais provoquer un 40001. La relance l'absorbe ; à garder en tête si des « conflit de sérialisation » apparaissent au journal.
2. `prise-en-charge-societe.ts:449-455` : la prolongation de la protection de la Société ne regarde que les présentations (`perimetreOccupeParPresentation`), pas l'option d'appel. Sans écrivain d'option aujourd'hui, aucun effet ; à trancher quand l'écrivain arrivera (une option ne devrait pas pouvoir coexister avec une protection de la Société).
3. `option-appel.ts:70` : un client sans délégué `teamMemberDemande` rend `false` en silence, et les types des gardes (`Pick<…, "presentationEntreprise">`) n'exigent pas ce délégué. Tous les appelants actuels passent le client global ou une vraie transaction, donc rien n'est perdu aujourd'hui ; un futur appelant qui passerait un client réduit perdrait la garde sans erreur. Correctif possible : exiger le délégué dans le type des gardes.
4. `option-appel.ts:148` : une cible `["siret"]` seule est lue comme l'index de l'option. Un autre index unique sur une colonne `siret` seule existe dans le schéma (table de prospection) ; sans risque tant que les deux écritures ne partagent pas une transaction. Correctif possible : vérifier aussi `meta.modelName` quand il est présent.

## Preuves

- `prisma generate` ; Vitest `src/features/apporteurs-reseau` et `src/server/equipe/demandes` à la tête relue : **555 fichiers, 7 102 tests verts** (3 sautés, 7 à faire, préexistants).
- `tests/integration/apporteurs/option-appel-postgres.spec.ts` sur un **Postgres 16 local jetable** avec pgvector et toutes les migrations appliquées : **9 tests verts**, dont l'interblocage relancé, deux options simultanées sur un établissement, l'option échue qui garde la place et la panne au milieu de la prise en charge.
