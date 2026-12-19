# Relecture de la PR #4177 (messages des gestes d'appel)

- **Tête relue** : `9178b3e03f0850f2076c9c59731ad99558993eee` (branche `claude/appel-messages-branches`).
- **Périmètre** : seulement les commits propres `e30f5b4943` et `9178b3e03f` (diff `790b88f7d2..9178b3e03f`, 12 fichiers). Tout ce qui vient de main, de `claude/appel-emetteurs` et de `claude/appel-espace-moteur` est écarté.
- **Verdict : BON AVEC RÉSERVES.** Aucun constat bloquant. Un constat moyen (habilitation non revérifiée sur « demander le message ») et quelques réserves mineures.

## Points demandés

| #   | Point                                                                           | Résultat                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Un 2e clic sur « prendre » n'envoie rien                                        | **Tenu.** `appel-gestes.ts` : le rejeu rend `fait("pris", true)` avant tout `apres.push` ; les messages ne sont poussés qu'après `count === 1`.                                                                                                                                                                                                                                              |
| 2   | Message au client après un essai : une seule fois                               | **Tenu.** `reserverMessageClient` fait `updateMany {id, regime, c2DemandeAt:null, c2EnvoyeAt:null}` dans la transaction ; la mise en file vient après (`mettreEnFileMessageClient`) ; `c2EnvoyeAt` n'est posé que si la file répond « mis en file » ; `jobId` stable. Deux gestes simultanés : un seul voit `count === 1`. Réserve R3 sur le cas « réservation posée, jamais mise en file ». |
| 3   | E-mail « délai fini » seulement si `repriseAt` posé ET `appelEtat = 'echue'`    | **Tenu dans le code** (`emetteurs-appel.ts:372`, relu en base) et appelé seulement pour le motif « appel échu » (`echeance-appel.ts`). **Non gardé par un test unitaire** : voir R4.                                                                                                                                                                                                         |
| 4   | Aucun envoi dans une transaction ; une erreur d'envoi ne change pas le résultat | **Tenu.** Seule la réservation `c2DemandeAt` est écrite en transaction. Tous les envois sont dans `apres[]`, joués après le commit ; les fonctions de `messages-gestes-appel.ts` attrapent tout (`sansErreur`, `informer`) ; `apresReprise` est en plus protégé par `.catch` dans l'échéance. Réserve R2 sur le message affiché.                                                             |
| 5   | `db` transmis à `lireReservations` (`garde-occupation.ts`)                      | **Tenu.** `garde-occupation.ts:33` passe maintenant `db`. Mutation jouée : remplacer par `undefined` fait rougir `garde-occupation-reservations.spec.ts`.                                                                                                                                                                                                                                    |
| 6   | Infos Telegram : sans son, une fois, sans note libre ni coordonnées             | **Tenu.** `silencieux: true`, `refuserSansGarde: true`, clés `appel-info-prise                                                                                                                                                                                                                                                                                                               | essai | contact-<id>[-n]` ; textes = prénom de l'apporteur + nom d'entreprise + heure + moyen/suite en liste fermée + lien console. Aucune note, aucun nom de la personne jointe, aucune coordonnée. |
| 7   | Interrupteur éteint ou illisible = aucun envoi ni réservation                   | **Tenu.** `messagesAppelAllumes` rend faux sur erreur ; clé absente, JSON mal formé ou sans date = éteint (`lireValeur`) ; contrôlé avant la réservation et avant chaque envoi. Réserve R3.                                                                                                                                                                                                  |
| 8   | Textes simples, exacts, sans promesse fausse                                    | **Presque.** Les trois textes Telegram sont exacts. Un texte à l'apporteur peut être faux (R2).                                                                                                                                                                                                                                                                                              |

## Constats, par gravité

### Moyen

**M1 — « Demander le message » ne revérifie pas que l'apporteur est encore habilité.**
`src/server/equipe/demandes/appel-gestes.ts:784-800`. La prise (l. 365), l'essai (l. 515) et le contact (l. 693) appellent `apporteurAutorise`. `demanderMessageAppel` non : il ne vérifie que `lireDemande` (la demande lui appartient) et l'état « essai ». Scénario : un apporteur dont l'habilitation a été retirée après son essai, mais dont l'option court encore, peut encore faire envoyer au client un message au nom d'Axion-IA.com.
Correctif : dans le corps de `demanderMessageAppel`, avant la réservation, ajouter `if (!(await apporteurAutorise(tx, e.apporteurId, sirenNet(d.siren), false))) return refus("non_prenable");`, avec un test dans `appel-messages-gestes-postgres.spec.ts`.

### Mineur

**R2 — Le bandeau « Message envoyé au client. » peut être faux.**
`appel-gestes.ts:799` rend `fait("message")` dès que la réservation est posée, puis `mettreEnFileMessageClient` (`emetteurs-appel.ts:266, 275, 304, 308`) lève la réservation si l'adresse du client manque, si la file refuse ou si une erreur survient. Le bandeau (`textes-appel.ts:77`) dit pourtant « Message envoyé au client. ». Même chose, plus rare, quand un client s'est opposé (message retenu).
Correctif : soit adoucir le texte (« Message demandé au client. »), soit faire rendre à `mettreEnFileMessageClient` son résultat au geste (au prix de passer l'envoi avant le retour, toujours hors transaction).

**R3 — Réservation orpheline si l'envoi ne se fait jamais.**
`messages-gestes-appel.ts:246` et `:219` : après la transaction, l'interrupteur est relu ; s'il vient d'être éteint, ou si le processus s'arrête entre le commit et la mise en file, `c2DemandeAt` reste posé, `c2EnvoyeAt` vide, et plus aucun essai ni clic ne pourra reprendre le message (« deja »). Pas de double envoi (c'est le bon sens de l'échec), mais un message perdu sans trace.
Correctif : ne pas relire l'interrupteur dans `apresEssai` quand une réservation a été posée (la décision a été prise dans la transaction), et/ou laisser le relevé périodique lever les réservations de plus de N minutes sans `c2EnvoyeAt`.

**R4 — La garde « `repriseAt` ET `echue` » de `emettreDelaiFini` n'est couverte que par le test Postgres.**
Mutation jouée : retirer `|| l.appelEtat !== "echue"` (`emetteurs-appel.ts:372`) laisse les 709 tests unitaires de `src/server/equipe/demandes/__tests__` au vert. Seul `tests/integration/apporteurs/appel-messages-gestes-postgres.spec.ts`, non rejoué ici (voir plus bas), la couvre.
Correctif : un test unitaire avec `lireLigne` simulé : ligne reprise mais `appelEtat = 'essai'` → « ignore », aucun `envoyer`.

**R5 — Le texte Telegram de contact dit « a parlé à » même si l'apporteur n'est pas habilité.**
`appel-gestes.ts:751-766` : `apresContact` est poussé pour tout `auteur === "apporteur"`, y compris quand `apporteurNonHabilite` (contact enregistré à contrôler). Texte exact pour l'équipe mais sans signal du contrôle à faire. Faible gravité : le lien console mène à la demande.
Correctif : ne pas informer, ou ajouter « à contrôler », quand `apporteurNonHabilite`.

## Contrôles réellement joués

- `pnpm install --frozen-lockfile`, `pnpm prisma generate` : OK.
- `pnpm vitest run` sur `messages-gestes-appel.spec.ts`, `garde-occupation-reservations.spec.ts`, `garde.spec.ts`, `gestes-branchement.spec.ts` : **4 fichiers, 77 tests, tous verts**.
- Mutation 1 : `db` remplacé par `undefined` dans `garde-occupation.ts` → `garde-occupation-reservations.spec.ts` rougit (1 échec attendu) ; rétabli.
- Mutation 2 : retrait de la condition `echue` dans `emettreDelaiFini` → tout le dossier `src/server/equipe/demandes/__tests__` reste vert (709 verts, 22 ignorés, 1 à faire) ; rétabli (voir R4).
- `tsc --noEmit` sur tout le projet : aucune erreur.
- `prettier --check` sur les 5 fichiers de production touchés : OK.

**Non joués** : tests Postgres (`tests/integration/apporteurs/appel-messages-gestes-postgres.spec.ts` et autres, base non installée dans cette routine) ; ESLint ; `tests/unit/ci` en entier et les quatre tests de la liste « avant de finir » ; `vitest related` complet. La relecture des points 2 et 3 sur la base réelle reste donc à confirmer par la CI de la PR.
