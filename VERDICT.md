# Verdict de relecture : SIRET ajouté après un contact

- Branche relue : `claude/siret-apres-contact`, tête `11f1d198512c1fad843ea6c248e437152bcd6b18`
- Base de comparaison : `claude/parcours-corrections` (diff `...`, 11 fichiers, 5 commits)
- Angle : données, argent, transactions. Relecture seule : la branche et la PR ne sont pas modifiées.

## Verdict : BON AVEC RÉSERVES

Le cœur du lot est juste : l'ajout du SIRET après un contact noté par l'apporteur rejoue exactement les contrôles du
geste « contact », dans la même transaction Serializable, sous les mêmes verrous, et la réservation part de la date
du contact déclaré. Les essais de concurrence (double clic, deux administrateurs, deux apporteurs sur la même
entreprise) donnent toujours une seule présentation. Les réserves portent sur la section en lecture seule
« Rappels annoncés, sans nouvelles » (coût de la requête, demandes d'essai) ; aucune ne touche une donnée écrite.

## Points vérifiés (conformes)

| Point                                           | Constat                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verrous et ordre                                | `completerSiret` passe par `executer` (`gestes-equipe.ts:227`) : verrou en première requête, SIREN lu + SIREN du SIRET saisi, triés, puis la demande ; `maintenant` relu dans la fonction relancée ; relance sur conflit de sérialisation (`avecRelanceSerialisation`) et relance bornée si le SIREN change entre lecture et verrou.                                                                                                  |
| Lectures sous `tx`                              | `lireDemandeVivante`, `lireContactSansSuite` (`gestes-equipe.ts:398`) et toute la chaîne `controlerEtReserverContact` (`controles-contact.ts:113`) lisent avec `tx`.                                                                                                                                                                                                                                                                  |
| Écriture gardée                                 | L'`updateMany` du chemin « contact » (`gestes-equipe.ts:473`) re-pose toutes les conditions lues (`siret` vide, pas de présentation, pas de reprise, même `appelContactId`, SIREN vide ou égal) ; `count !== 1` lève un refus et annule la présentation créée dans la même transaction.                                                                                                                                               |
| Traces et messages après la transaction         | Les deux traces (`demande.siret_complete`, puis `siret_contact_reserve` ou `siret_contact_a_trancher`) partent après `executer`, avec l'identifiant de la demande et un code fermé seulement. Aucun e-mail.                                                                                                                                                                                                                           |
| Extraction sans effet sur le geste d'origine    | `noterContactAppel` (`appel-gestes.ts:648`) appelle la fonction partagée avec `declareAt = maintenant` et sans `controle` : le cas « réservation déjà finie » ne peut pas se produire (`declareAt < maintenant` faux), l'ordre habilitation → présentation existante → périmètre occupé → pris par un autre → réservation est identique, et `apporteurAutorise` est déplacé tel quel. Les 36 tests Postgres du geste d'appel passent. |
| Tiers arrivé entre-temps                        | `perimetreOccupe` et `occupeeParUnAutre` sont évalués à l'heure du geste de l'équipe : un tiers qui tient l'entreprise garde la priorité, la demande passe « à trancher », rien n'est réservé.                                                                                                                                                                                                                                        |
| Doute                                           | Ligne en examen ou non retenue, ligne remplacée par une correction, apporteur plus habilité, délai de réservation déjà écoulé : « à trancher », aucune présentation.                                                                                                                                                                                                                                                                  |
| Même SIREN que l'apporteur                      | `apporteurAutorise(tx, apporteurId, sirenNeuf, false)` rend faux : « à trancher ». Testé.                                                                                                                                                                                                                                                                                                                                             |
| Contact noté par la Société, ou demande reprise | `lireContactSansSuite` rend `null` : comportement d'avant (refus « demande engagée », ou SIRET simple). Testé.                                                                                                                                                                                                                                                                                                                        |
| Droits                                          | `acces` (`gestes-equipe.ts:178`) : session et rôle `admin` ou `super_admin`, puis interrupteur `equipe.console_appels` relu à chaque geste ; illisible = éteint.                                                                                                                                                                                                                                                                      |
| Interrupteur éteint                             | Refus avant toute lecture ou écriture (essai temporaire ci-dessous). La section des rappels n'est pas lue quand l'interrupteur est éteint (test de page).                                                                                                                                                                                                                                                                             |
| Suppressions, migrations, statistiques          | Aucun `.delete(`, `deleteMany` ni `DELETE FROM` ajouté dans `src/` ; aucune migration ; la liste des rappels ne totalise ni ne regroupe par apporteur.                                                                                                                                                                                                                                                                                |
| Données personnelles dans les traces            | Aucune : identifiant de demande et code de motif seulement. Le test vérifie que l'identifiant d'apporteur n'y figure pas.                                                                                                                                                                                                                                                                                                             |
| Section « Rappels »                             | Lecture seule, aucun envoi, plus ancien d'abord, 30 lignes affichées, 200 lues au plus ; une panne de lecture laisse la liste « À relancer » affichée.                                                                                                                                                                                                                                                                                |

## Constats

### Réserve 1 (moyenne, performance) : la requête des rappels parcourt tout le journal d'appel à chaque affichage

`src/server/equipe/demandes/rappels-sans-suite.ts:67`. Le `WITH dernieres AS (SELECT DISTINCT ON (a.demande_id) …)`
porte sur **toute** la table `team_member_demande_appels`, sans filtre : le `LIMIT 200` (ligne 88) borne le résultat,
pas le travail. Le coût croît avec le journal entier, à chaque chargement de l'écran « À relancer », y compris pour
les demandes reprises, d'un autre régime ou effacées, écartées seulement après coup.

Correctif proposé : restreindre la CTE aux demandes candidates avant le `DISTINCT ON`, par exemple
`WHERE a.demande_id IN (SELECT id FROM team_member_demandes WHERE regime = 'appel_v4' AND appel_contact_id IS NOT NULL AND reprise_at IS NULL)`,
ce qui laisse l'index `(demande_id, declare_at)` servir le tri. Résultat inchangé ; le test Postgres existant suffit à le vérifier.

### Réserve 2 (faible) : les demandes qui ressemblent à un essai sont listées sans étiquette

`src/server/equipe/demandes/rappels-sans-suite.ts:94`. La liste voisine « À relancer » écarte et compte les demandes
qui ressemblent à un essai (`estSoumissionDeTest`, `a-relancer.ts:218`) et les remet avec `?tests=1`. La nouvelle
section ne fait ni l'un ni l'autre : une demande d'essai y apparaît comme une vraie.

Correctif proposé : appliquer le même repérage après lecture et soit écarter ces lignes en le disant, soit les
étiqueter « Test ? », en suivant le filtre `tests` de la page.

### Remarque 1 (faible) : panne de lecture des rappels sans journal

`src/app/[locale]/(admin)/[adminPrefix]/collaborateurs/demandes/a-relancer/page.tsx:80`. Le `catch` affiche le
message et n'écrit rien au journal serveur : une panne durable ne se voit qu'à l'écran. Correctif : un
`console.error` (ou le journal du projet) avec un code fixe, sans donnée de la demande.

### Remarque 2 (information, pas un défaut du lot) : deux mécanismes de verrou sur la même demande

L'examen d'un appel (`examen-appel.ts:191`) verrouille la ligne de la demande par `FOR UPDATE`, le geste de l'équipe
par verrou consultatif. Ils ne s'excluent pas l'un l'autre ; c'est le niveau Serializable qui protège le croisement
« SIRET ajouté » / « examen ouvert ou clos » sur la même ligne de contact (lecture croisée → conflit, relance). Le
cas est sain aujourd'hui ; à garder en tête si l'un des deux gestes quitte un jour le niveau Serializable.

## Tests lancés (résultats réels)

Postgres 16 local, base jetable `axion_test`, `prisma migrate deploy` complet.

| Commande                                                                                                                                                            | Résultat                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `vitest --config vitest.integration.config.ts` sur `siret-apres-contact-postgres`, `rappels-sans-suite-postgres`, `gestes-equipe-postgres`, `appel-gestes-postgres` | **4 fichiers, 91 tests passés** (15 + 11 + 29 + 36) |
| Tests unitaires du lot : page « À relancer », carte « contact après SIRET », `rappels-sans-suite.spec.ts`                                                           | **3 fichiers, 36 tests passés**                     |
| Essai temporaire de concurrence sur Postgres (non poussé, supprimé), lancé **3 fois**                                                                               | **5/5 à chaque passe**                              |

Contenu de l'essai temporaire :

1. Cinq ajouts simultanés du même SIRET sur la même demande (double clic, plusieurs administrateurs) : tous réussis, un seul écrit, les autres « déjà ajouté » ; une seule présentation ; une seule trace de réservation ; affectation « gardée ».
2. Deux SIRET différents du même SIREN ajoutés en même temps sur la même demande : un seul réussit, une seule présentation.
3. Deux apporteurs, deux contacts sans SIRET sur la même entreprise, SIRET ajoutés en même temps (trois rafales) : une seule présentation ; une demande « gardée », l'autre « à trancher ».
4. Interrupteur éteint : refus, SIRET non écrit, aucune présentation.
5. Rôle non administrateur : refus, aucune présentation.

Non joués : `tsc`, ESLint, Prettier et `tests/unit/ci` (hors de l'angle de cette relecture ; la CI fait foi).
