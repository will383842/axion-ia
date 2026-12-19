# Corrections de la PR #4186 (lot A)

Tête finale de `claude/appel-assemblage` : `2e37e5176145df6d5ab14a4a8d4fff8ec0bfe83f` (tête de départ : `45cefe53`, conforme).

## Ce qui a été fait

0. Commit `abaf63de` (2 tests e2e) repris de `claude/appel-assemblage-suite` (cherry-pick `13d8bac3`).
1. Test `appel-espace-actions-postgres.spec.ts` : l'ordre dans `appel-gestes.ts` n'est pas changé. Le cas « ancien écran » est fait après l'heure initiale (12 h 05) et rend `conflit`. Un cas séparé, avant l'heure, rend `essai_trop_tot`. Rien n'est affaibli.
2. Clôture d'examen « maintenir » (`examen-appel.ts`) : si la demande a un SIRET, un contact d'apporteur (la ligne examinée), ni présentation ni reprise, `controlerEtReserverContact` est rejoué dans la même transaction (SIREN triés puis demande, puis la ligne en `FOR UPDATE`). Réservation impossible : demande « à trancher » et alerte équipe après la transaction. Cas Postgres ajoutés dans `siret-apres-contact-postgres.spec.ts` (réservation rejouée ; réservation impossible).
3. E-mail « réservée » : nouvelle fonction `apresReservationTardive` (même interrupteur que les autres, `emettreReservee`, fin de réservation et date du contact), appelée après la transaction par l'ajout du SIRET (`gestes-equipe.ts`) et par la clôture. Seulement si une réservation neuve est posée ; une seule fois par demande (même `jobId`). Testé (unitaire et Postgres, rejeu compris).
4. Verrou de `examen-appel.ts` : les verrous consultatifs partagés (SIREN puis demande) passent désormais en premier, puis `FOR UPDATE` sur la ligne. Sans danger d'interblocage : la ligne n'est verrouillée qu'après les verrous consultatifs, dans le même ordre que les autres gestes, donc aucun geste ne la tient en attendant un verrou du SIREN. Le SIREN est lu hors transaction et relu sous verrou (3 essais).

Aucun interrupteur allumé, aucune migration, aucun `delete` ajouté. Interrupteurs éteints : comportement inchangé (l'examen et les gestes restent refusés avant toute écriture).

## Tests

- Point 1, rouge puis vert : avec l'ancien fichier de test, « double envoi … » rouge (1 échec sur 11) ; avec le nouveau, 11/11 verts.
- `siret-apres-contact-postgres.spec.ts` : 17/17 (dont 2 nouveaux cas d'examen).
- `appel-espace-actions-postgres`, `suites-examen-appel`, `appel-gestes-postgres`, `appel-emetteurs-postgres` : verts (90 passés, 5 sautés dont l'essai simultané, qui exige sa propre base).
- Unitaires `src/server/equipe/demandes` et `src/server/actions/equipe` : 385/385 sur les fichiers touchés (examen : verrous dans l'ordre, réservation rejouée, impossible, rien sans SIRET ni en « ne pas retenir », panne d'e-mail sans effet sur la clôture).
- `tests/unit/ci` en entier, `a11y/structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 2293 passés, 11 sautés, 0 échec.
- tsc, prettier, eslint : propres (tsc aussi via le crochet de commit).
- Garde « retirer puis voir rougir » : le test d'ordre des verrous de l'examen est le garde de l'ajout du point 4 ; non rejoué en retirant le code.

## Réserves

- `src/server/equipe/demandes/__tests__/echeance-appel-ecrivains.spec.ts` est rouge AVANT mes changements (vérifié sur l'arbre d'origine) : `src/features/apporteurs-reseau/attribution-appel.ts` écrit `repriseAt`/`appel_v4` sans être classé. Non traité ici.
- Une panne du serveur Redis local de la machine d'essai (port 6381) n'a pas d'effet sur les résultats.
