# Analyse : seo/p-autonomie-6 (PR 3936) contre origin/main (2026-12-17)

Verdict : **PAS OBSOLÈTE**. La partie dépense (lot L6) est déjà dans main, sous une forme plus
récente (lot l7, commit 888077fa09). Le verrou par passage (p-autonomie-6) n'y est pas : il est
rejoué ici, seul, sur la branche `seo/p-autonomie-6-rebase` partie de `origin/main` (19c2e38e6).

Méthode : `git diff origin/main origin/seo/p-autonomie-6` sur `equipe/depense/*`, `plafonds.ts`,
`routes.ts`, `verrou.ts` et leurs tests ; lecture de main tel qu'il est.
Aucune migration, aucun montant, `package.json` et `src/proxy.ts` non touchés.

## Garde-fous L6 retrouvés dans main (rien à rejouer)

| Garde-fou                                                                               | Fichier:ligne (main)                                                      |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Plafonds lus des variables d'environnement, `null` si un seul manque (jamais de défaut) | `src/server/seo-pilotage/equipe/plafonds.ts:20`                           |
| Refus `plafonds_absents` (échec FERMÉ) au calcul                                        | `src/server/seo-pilotage/equipe/depense/decider.ts:46`                    |
| Refus `plafonds_absents` dans la réservation                                            | `src/server/seo-pilotage/equipe/depense/reserver.ts:78`                   |
| Accordé arrondi au cent inférieur, refus sous le minimum utile                          | `src/server/seo-pilotage/equipe/depense/decider.ts:74`                    |
| Montants en dix-millièmes entiers                                                       | `src/server/seo-pilotage/equipe/depense/decider.ts:3`                     |
| Verrou consultatif par `$executeRaw` (jamais `$queryRaw`)                               | `src/server/seo-pilotage/equipe/depense/reserver.ts:70`                   |
| Clé de réservation rejouée refusée si soldée ou autre demande (`cle_deja_utilisee`)     | `src/server/seo-pilotage/equipe/depense/reserver.ts:55-56`                |
| Contre-calcul des quatre plafonds APRÈS la ligne posée                                  | `src/server/seo-pilotage/equipe/depense/reserver.ts:98-105`               |
| `run_id` exigé hors forfait                                                             | `src/server/seo-pilotage/equipe/routes.ts:187` (après rejeu ; main : 152) |
| Cumuls rendus seulement pour `depense_v === 1`                                          | `src/server/seo-pilotage/equipe/routes.ts:109` (après rejeu ; main : 84)  |
| `budget_cli_usd` calculé côté serveur (accordé − marge), `null` au forfait              | `src/server/seo-pilotage/equipe/routes.ts:214` (après rejeu ; main : 179) |
| Spec CI des garde-fous L6                                                               | `tests/unit/ci/seo-equipe-depense-l6-garde-fous.spec.ts:12-41`            |

Ce que la branche a de DIFFÉRENT sur ces fichiers est en RETARD sur main, pas en avance :
constantes de plafonds codées (main les a remplacées par les variables d'environnement, avec des
commentaires qui portaient des montants, retirés dans main), pas de `plafonds_absents`, pas de
`budget_cli_usd`. **Rien de cela n'est rejoué.** Les specs `decider`, `routes`, `concurrence`,
`idempotence` et la spec CI L6 de main restent celles de main.

## Rejoué (cherry-pick sans conflit, contenu identique à la branche d'origine)

1. `71a0ac629` → verrou par passage avec bail de 3 h : forme `{passage, type}` (types fermés
   hebdo, medecin, verificateur, mensuel), clé `seo_equipe_passage:<type>:<date>`, bail par type
   `seo_equipe_bail:<type>`, reprise d'un verrou expiré par compare-and-swap sur `updatedAt`.
   Ancienne forme `{semaine}` inchangée. Pourquoi : absent de main (`poserVerrouPassage`,
   `RE_PASSAGE`, `BAIL_MS` introuvables sur `origin/main`) ; un passage tué bloquait la semaine.
2. `9df237fbe` → `run_id` obligatoire et comparé pour la forme `{passage, type}`. Pourquoi : sans
   lui, un passage repris pouvait conclure (fini/echoue) à la place du nouveau détenteur.

Fichiers : `src/server/seo-pilotage/equipe/verrou.ts`, `src/server/seo-pilotage/equipe/routes.ts`
(bloc `traiterVerrou` seulement ; la partie dépense de main est intacte),
`src/server/seo-pilotage/equipe/__tests__/verrou-passage-bail.spec.ts` (23 tests, aucun montant).

## Contrôles

- `npx vitest run src/server/seo-pilotage/equipe tests/unit/ci/seo-equipe-depense-l6-garde-fous.spec.ts` :
  8 fichiers, 141 tests verts.
- ESLint et Prettier : propres sur les trois fichiers. `tsc --noEmit` : aucune erreur sur `equipe/`.
- Tests d'intégration (`tests/integration/seo-equipe-depenses/*`) non lancés : base Postgres requise,
  et ils ne sont pas touchés par le rejeu.

## À faire par un humain

- Relire `routes.ts` (`traiterVerrou`) : pour la forme `{passage, type}`, les cumuls sont lus sous la
  clé `<type>:<date>` au lieu d'une semaine ISO (repris tel quel de la branche).
- Fermer la PR 3936 et ouvrir, si accord, une PR depuis `seo/p-autonomie-6-rebase` (non ouverte ici).

## Limites connues

- Plusieurs types de passage (hebdo, médecin, vérificateur, mensuel) peuvent tourner en même temps
  sur la même semaine : le bail est par type, pas par semaine. Seuls les plafonds jour, semaine et
  mois les bornent ensemble.
- La réservation de dépense n'est pas liée au détenteur du verrou (état de main) : un passage dont le
  bail a été repris garde sa réservation jusqu'à son terme.
