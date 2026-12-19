À CORRIGER

# Relecture finale de la PR #4186 (assemblage des lots du parcours d'appel)

Tête relue : `45cefe53f1917a565838425d5acf2c8eb8bb6524` (branche `claude/appel-assemblage`).
Diff relu : `git diff origin/main...45cefe53` (68 fichiers). Relecture centrée sur ce qui casse ENTRE les lots.
Branche de PR non modifiée.

## Constats

### 1. IMPORTANT : un test Postgres passe sur `main` et échoue sur la tête (perdu dans l'assemblage)

- `tests/integration/apporteurs/appel-espace-actions-postgres.spec.ts:317`, à cause de
  `src/server/equipe/demandes/appel-gestes.ts:490-492`.
- Scénario : un lot (« corrections du parcours d'appel ») contrôle désormais `essai_trop_tot` AVANT la comparaison
  d'écran. Le test « double envoi … l'ancien écran (vues 0) est refusé » attend `refus=conflit`, l'action rend
  `refus=essai_trop_tot`.
- Preuve : sur `origin/main`, 11/11 ; sur la tête, 1 échec / 11. Ce fichier n'est lancé par aucun job de `ci.yml`
  (seul `isolation-entre-apporteurs` l'est) : la CI restera verte malgré lui.
- Correctif : choisir l'ordre voulu et aligner le test (par exemple un 2e essai « après l'heure » pour garder le cas
  « ancien écran = conflit », et un cas séparé pour `essai_trop_tot`). Ne pas l'affaiblir.

### 2. IMPORTANT : SIRET ajouté pendant un examen, puis appel maintenu : la réservation n'est jamais rejouée

- `src/server/equipe/demandes/controles-contact.ts:123`, `src/server/equipe/demandes/gestes-equipe.ts:462`,
  `src/server/equipe/demandes/examen-appel.ts:552` (clôture « maintenir » : rien d'autre).
- Scénario : contact noté par l'apporteur sans SIRET ; l'équipe ouvre l'examen (`doute`) ; l'équipe ajoute le SIRET
  → `a_trancher / appel_examine`, aucune présentation ; l'examen est clos « maintenu ». Rien ne repose la
  réservation : la demande reste `a_trancher`, aucune alerte, et le délai compté depuis l'appel continue de courir
  (au-delà, `reservation_finie`). Risque de commission perdue si personne ne tranche à la main.
- Correctif proposé : à la clôture « maintenir », si la demande a un SIRET, un contact apporteur, ni présentation ni
  reprise, rejouer `controlerEtReserverContact` dans la même transaction (même verrou), ou à défaut alerter l'équipe
  après la transaction. Ajouter le cas au test Postgres `siret-apres-contact`.

### 3. IMPORTANT : concordance e-mail / espace sur la réservation posée par l'ajout du SIRET

- `src/server/equipe/demandes/gestes-equipe.ts:573` (trace seule) comparé à `appel-gestes.ts` (`apresContact`
  → `emettreReservee`).
- Scénario : SIRET ajouté après un contact, présentation réservée. L'espace affiche « réservée jusqu'au … »
  (`construire-appel.ts`), la console dit « L'entreprise est réservée à l'apporteur », mais l'apporteur ne reçoit
  pas l'e-mail « réservée » que le même résultat déclenche au geste « contact ». Aucun test ne fixe ce choix.
- Correctif : après la transaction, appeler la même suite (`emettreReservee` avec la fin de réservation et la date du
  contact), derrière le même interrupteur ; ou documenter et tester l'absence voulue.

### 4. MINEUR : deux protocoles de verrou sur la même demande

- `src/server/equipe/demandes/examen-appel.ts:272` (verrou de ligne `FOR UPDATE`, sans verrou de SIREN) alors que
  gestes, attribution, échéance et SIRET après contact prennent SIREN triés puis demande (verrous consultatifs).
- Pas d'écriture fautive trouvée : Serializable et la relance rattrapent les courses (essais Postgres verts), et la
  naissance d'une commission prend bien le verrou de la ligne (`verrouillerDemandes`). Mais la règle « verrous dans le
  même ordre » n'est pas uniforme ; une évolution qui ajouterait le verrou de SIREN dans l'examen devra le prendre
  AVANT la ligne.
- Correctif : documenter l'exception dans l'en-tête, ou aligner sur `verrouillerDemande` d'`option-appel.ts`.

## Points vérifiés sans défaut

- Attribution console (`affectation-forcee.ts`, `attribution-appel.ts`) : heure lue dans la fonction relancée,
  SIREN triés puis demande, lectures par `tx`, écriture conditionnelle qui annule tout si elle ne prend pas ;
  réservation d'un autre = refus non confirmable ; option d'un autre à l'heure = confirmation avant toute écriture ;
  e-mail (`jobId` stable) et alerte après la transaction ; un seul e-mail remplace l'annonce d'avant.
- Argent : examen ouvert = virement en attente (règle de `examen-commission.ts` inchangée) ; non retenu = naissance
  écartée sous verrou (SIREN, puis demandes, puis relecture), y compris la part du parrain ; même SIREN refusé au
  contrôle d'apporteur ; avoir neutre sans e-mail ; une commission déjà versée n'est pas touchée (alerte seulement).
- Interrupteurs : console des appels et messages d'appel lus en base, illisible = éteint ; la naissance retenue ne
  dépend d'aucun interrupteur. Aucune migration nouvelle dans le diff.
- Sécurité : examen réservé au super administrateur relu en base ; attribution par `auth` + habilitation ; journaux
  techniques à codes fermés. Aucun défaut de sécurité relevé.
- Tests : aucun `.skip`, `.only` ou `.todo` ajouté ; les attentes modifiées suivent un comportement voulu (geste
  « demander le message » branché), sauf le constat 1.

## Tests lancés (bac à sable, Postgres 16 local)

- Vitest unitaires des 27 fichiers de test touchés : 27 fichiers, 704 tests, tous verts.
- Vitest Postgres des 9 fichiers d'intégration touchés : 562 verts, 1 rouge (constat 1), 6 sautés sans
  `APPEL_TEST_DATABASE_URL` ; relancés avec elle : 6/6 verts.
- `appel-espace-actions-postgres.spec.ts` sur `origin/main` : 11/11 verts (preuve de la régression).
- `tsc --noEmit` : 0 erreur. `eslint` des fichiers ajoutés ou modifiés : 0 erreur.
- Non lancé : le parcours Playwright `29-parcours-appel-complets.spec.ts` (serveur complet non démarré).
