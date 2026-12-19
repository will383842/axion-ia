# Relecture du delta de la PR #4139 (`claude/appel-echeance`), depuis 2ad627fe

**VERDICT : BON**, avec trois remarques mineures qui ne bloquent pas la fusion (R1 à R3).

- Tête relue : `c60bee77890eb338e19cebb4aee99783431cdd7e`, celle qui était attendue. La PR n'a pas été modifiée.
- Ce qui a été relu : les commits `680089a37d`, `f992174740` et `c60bee7789`, plus la résolution du conflit dans la
  fusion de `main` `a0f314009b` (`src/server/actions/equipe/demandes.ts` : c'est la version de la PR qui a été
  gardée, ce qui est juste). Les apports de `main` n'ont pas été relus.
- Points déjà tranchés, pas rediscutés ici : l'échéance, la réparation et la prise en charge restent hors
  interrupteur. Une ligne appel_v4 sans `promesse_client_at` est rendue à l'équipe avec le motif `appel_sans_offre`,
  sans prise en charge. On a vérifié que la branche `claude/appel-gestes` refuse de poser une option sans promesse
  (`non_prenable`). La règle est donc cohérente : une option ou un essai a toujours une promesse.

## Ce qui a été lancé

| Contrôle                                                                                                                                                                   | Résultat                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `prisma generate`, puis `tsc --noEmit` (13 Go)                                                                                                                             | **0 erreur**                                      |
| Vitest : `src/server/equipe/demandes`, `src/lib/equipe`, `src/server/actions/equipe`, `src/server/queue/workers`                                                           | **263 fichiers, 3 170 tests réussis** (1 à faire) |
| `tests/integration/apporteurs/echeance-appel-postgres.spec.ts` sur un **vrai Postgres 16 local avec pgvector**, toutes les migrations appliquées (`prisma migrate deploy`) | **18 sur 18 réussis** (12 avant le delta)         |
| Mutations (4 sur la spec Postgres, 1 sur le test statique des écrivains)                                                                                                   | **5 sur 5 tuées**                                 |

### Mutations

| #   | Code modifié exprès                                                                                     | Résultat                                        |
| --- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| D1  | L'heure est lue une seule fois avant la relance, puis réutilisée (l'ancienne M1, qui survivait)         | **tuée** (2 tests)                              |
| D2  | `promesse_client_at` ignorée : seule l'orpheline compte comme « sans offre »                            | **tuée**                                        |
| D3  | Le pré-filtre de la réparation ne vérifie plus qu'une prise en charge existe déjà (`NOT EXISTS`)        | **tuée** (2 tests)                              |
| D4  | L'orpheline est datée de sa limite (création + 10 min) au lieu de sa création                           | **tuée**                                        |
| D5  | `...HORS_REGIME_APPEL` retiré de l'écriture `inscrire` (`reprise.ts:43`, l'ancienne M10, qui survivait) | **tuée** par `echeance-appel-ecrivains.spec.ts` |

## Points demandés

| Point                                          | Constat                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transaction Serializable relancée              | OK : `echeance-appel.ts:213-271` et `:376-408` (`avecRelanceSerialisation` autour de `$transaction(…, OPTIONS_SERIALIZABLE)`).                                                                                                                                                                                                                                                                                                                       |
| `maintenant` calculé dans la fonction relancée | OK : `:220` et `:379`, après le verrou. Un test force maintenant une relance (« heure relue à CHAQUE essai »), et D1 est tuée.                                                                                                                                                                                                                                                                                                                       |
| Verrou de la demande en première requête       | OK : `:218` et `:378` (`verrouillerDemande(…, avecDemande: true)`). Le commentaire `:215-217` explique maintenant bien que le verrou fixe l'ordre de passage mais n'évite pas les conflits (ancien F6).                                                                                                                                                                                                                                              |
| Tout est lu avec `tx`                          | OK : `findUnique`, `priseEnChargeSociete.findFirst` et `teamMemberEvent.findFirst` passent tous par `tx`. La prise en charge reçoit `tx`. Seules la liste de départ et le pré-filtre SQL se font hors transaction : ils servent à trier les lignes, et tout est revérifié sous verrou.                                                                                                                                                               |
| Traces et alertes après la transaction         | OK : la trace `demande.reprise` est écrite après la transaction (`:274-277`). Le worker n'envoie les erreurs à Sentry qu'après le passage (`apporteur-crons-worker.ts:477-483`). Seule exception, voulue et documentée : la trace du refus de prise en charge est écrite dans la transaction, parce que la réparation la relit. Aucune alerte : `appel_echu` et `appel_sans_offre` ne font pas partie de `MOTIFS_ALERTES` (`alertes-reprise.ts:27`). |
| Aucun effet s'il n'y a aucune ligne appel_v4   | OK : `findMany` rend une liste vide, donc aucune transaction ne s'ouvre. Le pré-filtre ne rend rien, donc aucune transaction non plus. Le worker n'écrit dans le journal que si une ligne a été traitée (`:477`). Il reste deux lectures toutes les 5 minutes, sans écriture.                                                                                                                                                                        |
| Ancien régime inchangé                         | OK : la reprise historique, la garde et `garde_v3` ne bougent pas. `changerEtatGarde` refuse une ligne appel_v4 avec `transition_interdite` avant toute écriture (`garde-repository.ts:176`). Le test des écrivains vérifie désormais chaque `updateMany` qui écrit `reprisePar`.                                                                                                                                                                    |
| Types de motif complets partout                | OK : `MotifReprise` contient `appel_echu` et `appel_sans_offre` (`etat-rappel.ts:23-24`). Dans la file de la console, ces deux motifs ne s'affichent jamais en code brut (`file-rappel.ts:83-85`, testé dans `file-rappel.spec.ts`). Voir R1 pour le libellé.                                                                                                                                                                                        |

## Réserves des deux verdicts précédents

| Réserve                                                                                                                   | État                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| opus F1 / sonnet 2 : la réparation relisait 200 lignes à chaque passage, et les plus anciennes pouvaient ne jamais passer | **Levée** : pré-filtre SQL paramétré avec deux `NOT EXISTS` (`:351-373`), revérifié sous verrou. Testé : 2 lignes déjà réparées et 1 à réparer donnent 1 seule transaction, puis 0.                                                                       |
| opus F2 : pas d'interrupteur                                                                                              | **Levée par décision écrite** (`:29-33`, `apporteur-crons-worker.ts:471-472`), avec le test « HORS INTERRUPTEUR ».                                                                                                                                        |
| opus F3 : M1, M10 et M11 survivaient                                                                                      | **Levée** : M1 et M10 sont maintenant tuées (D1, D5). Le test « une panne sur une ligne n'arrête pas les suivantes » couvre M11 et vérifie aussi que l'erreur ne contient pas le SIREN.                                                                   |
| opus F4 / sonnet 1 : l'import n'était pas protégé par un `try`                                                            | **Levée** : `apporteur-crons-worker.ts:473-493`.                                                                                                                                                                                                          |
| opus F5 : les erreurs n'allaient pas jusqu'à Sentry                                                                       | **Levée** : les erreurs, réduites à leur nom, sont renvoyées au worker, qui en signale au plus 3 par passage.                                                                                                                                             |
| opus F6, F11 : commentaires inexacts                                                                                      | **Levée.**                                                                                                                                                                                                                                                |
| opus F7 : un refus comptait comme une réparation                                                                          | **Levée** (`:406`). Testé : `premier.repares` vaut 0.                                                                                                                                                                                                     |
| opus F8 : code en double                                                                                                  | **En partie** : `nomErreurNeutre` est réutilisé, mais `codeAbsent` reste en double (sans conséquence).                                                                                                                                                    |
| opus F9 : message de « Reprendre la main »                                                                                | **Levée** (`actions/equipe/demandes.ts:128-133`).                                                                                                                                                                                                         |
| opus F10 : motif `concurrence` trompeur                                                                                   | **Levée** (`garde-repository.ts:176`).                                                                                                                                                                                                                    |
| opus F12, F13 / sonnet 5                                                                                                  | **Levée** : les choix sont écrits dans l'en-tête (`:34-43`).                                                                                                                                                                                              |
| sonnet 3 : ligne orpheline                                                                                                | **Levée** : elle est reprise après 10 min, datée de sa création, sans prise en charge, une seule fois. Testé sur Postgres et avec une base simulée. Le délai est le même que celui de la garde, ce qui laisse à `poserGarde` largement le temps de finir. |
| sonnet 4 : une ligne en panne permanente reste en tête de liste                                                           | **Pas traitée**, mais elle se voit désormais dans Sentry. Voir R2.                                                                                                                                                                                        |
| sonnet 6 : motifs absents de `MotifReprise`                                                                               | **Levée.**                                                                                                                                                                                                                                                |
| sonnet 7 : pas de tests unitaires                                                                                         | **Levée** : `echeance-appel.spec.ts` couvre l'heure limite exacte, un état inconnu, une ligne sans limite, l'orpheline et le refus « occupée » tracé une seule fois.                                                                                      |

## Remarques mineures (non bloquantes)

**R1 — `src/server/equipe/demandes/file-rappel.ts:83-85` : une ligne `appel_sans_offre` s'affiche « Appel non pris ».**
Ce libellé n'est pas en code brut, donc la demande est respectée. Mais il est inexact : ce doublon n'a jamais été
proposé, donc personne n'a pu « ne pas prendre » l'appel. Le test `file-rappel.spec.ts` (« motifs de reprise lisibles »)
fige ce libellé pour les deux motifs.
_Correctif proposé :_ dans `motifAxion`, avant le libellé de l'appel, ajouter
`if (l.repriseMotif === "appel_sans_offre") return "Demande à traiter";` (le même libellé que pour un régime inconnu),
puis mettre le test à jour.

**R2 — `src/server/equipe/demandes/echeance-appel.ts:305` : le tri se fait par `id` croissant, sur 200 lignes au plus.**
Si 200 lignes tombaient en panne à chaque passage, elles prendraient toujours toute la place et bloqueraient les
suivantes. C'est un cas théorique : aujourd'hui, ces pannes remontent à Sentry (3 par passage).
_Correctif proposé (plus tard) :_ trier par heure limite, ou par `creeAt`, plutôt que par `id`.

**R3 — `src/lib/equipe/__tests__/motifs-alignes.spec.ts:31-41` : ce test ne vérifie que les types.**
À l'exécution, il passe toujours. Seul `tsc` (Gate A) rejetterait un motif absent de `MotifReprise`. C'est acceptable
tant que Gate A fait la vérification des types. Il suffit de le préciser dans le commentaire du test.

## Pour fusionner

Rien ne bloque. Le code du delta n'agit que sur des lignes appel_v4, et il n'en existera aucune tant que les gestes ne
seront pas branchés. R1 peut être corrigée dans la PR des gestes.
