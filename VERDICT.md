BON AVEC RÉSERVES — PR n° 4223, tête relue `1a15f53e7a37d25508229a4f127c7de6ae3ca2f4`

# Relecture de la PR 4223 (résultats d'envoi des e-mails d'appel)

Relu : `git diff origin/claude/appel-avant-allumage...origin/claude/g3b-resultats-envoi` (9 fichiers, dont 2 tests). Comparé aux constats 1 à 4 de `verdict/audit-g3b` et au verdict `verdict/corr-g3b`. Rien n'est poussé sur la branche de la PR.

## Ce qui est bon

- Constats 1 à 4 : chaque résultat est maintenant lu (`emettreAttribuee`, `emettreReponseClient`, les émetteurs des gestes via `sansErreur`, le résultat `ok: false` des gestes d'avenant) et tracé par le mécanisme existant (`team_member_events` avec l'action `demande.email_non_parti`, alerte équipe `alerterUrgent`, journal d'activité pour l'avenant).
- Aucun refus muet : l'attribution ajoute une phrase à l'avertissement affiché à l'équipe ; la page d'avenant rend désormais le message à la fiche (formulaire à retour d'état, comme l'avenant d'appel).
- Aucune donnée personnelle dans les traces : seuls le gabarit, le résultat, l'identifiant de la demande et de la réponse sont écrits ; le texte de l'alerte ne contient que le gabarit et le lien de la fiche ; l'avenant écrit seulement `issue: "refuse"`. Rien n'est envoyé à Sentry en plus.
- Aucune migration, file, tâche planifiée, dépendance ni interrupteur nouveau. Aucun `.delete(` ajouté. Transactions : les traces sont écrites après la transaction (`apres.push`).
- Les gestes d'appel gardent leur sortie anticipée interrupteur éteint : aucun changement de comportement à l'état éteint pour eux.

## Constats

1. **Réserve (faible) — `src/features/apporteurs-reseau/affectation-forcee.ts` ~l. 626-636, interrupteur éteint.** Quand l'interrupteur des messages d'appel est éteint, `emettreAttribuee` rend « ignore » : la PR écrit alors une ligne de fiche ET ajoute à chaque attribution forcée la phrase « règle ou interrupteur éteint » à l'avertissement affiché. C'est plus qu'une trace : un texte nouveau apparaît dans la console pour un état voulu. Correctif : pour « ignore », garder la ligne de fiche mais ne pas ajouter la phrase (ou ne l'ajouter qu'interrupteur allumé).
2. **Réserve (faible) — `console-actions.ts` (avenant de la page) ~l. 70.** Le message est rendu tel quel, alors que l'avenant d'appel passe par `messagePourEcran`. Les messages actuels de `proposition.ts` sont neutres : pas de défaut aujourd'hui, mais la protection n'est pas la même. Correctif : passer par `messagePourEcran`.
3. **Réserve — le rattrapage n'est pas étendu** aux gabarits « rappeler », « réservée » et à la réponse du client (le constat 2 et le constat 3 du correctif demandaient cette extension). Choix assumé et expliqué dans le verdict `corr-g3b` (risque de doublon, pas de colonne de réservation) : un échec laisse une trace et une alerte, mais n'est pas rejoué. À garder comme dette écrite avant allumage.
4. **Point à confirmer — `trace-emission.ts` ~l. 48.** Quand seul `submissionId` est donné (réponse du client), la recherche est un `findFirst` sans tri : si une soumission porte plusieurs demandes, la trace peut aller sur une autre. Non reproduit (pas de base lancée).

## Contre-épreuves rejouées (retrait du correctif, test rouge, remise)

- Constat 1 (lecture du résultat d'attribution retirée) : 1 test rouge.
- Constat 2 (lecture du résultat de la réponse retirée) : 1 test rouge.
- Constat 3 (résultat gardé par `sansErreur` retiré) : 1 test rouge.
- Constat 4 (trace du refus retirée, avenant d'appel puis avenant de la page) : 1 test rouge chacun.
  Arbre de travail remis propre après chaque essai.

## Tests lancés (résultats réels)

- `tsc --noEmit` : OK. ESLint et Prettier des 7 fichiers de code touchés : OK.
- Les 2 nouveaux fichiers de tests : 10 tests OK.
- Dossiers touchés (`src/server/equipe/demandes`, `avenant-page`, `admin-submissions`, `apporteurs-reseau/__tests__`) : 556 fichiers, 6839 tests OK (61 ignorés).
- `tests/unit/ci` en entier, structure-document, rate-limit, limites-connexion-admin, delai-interne : 252 fichiers OK (1 ignoré), 2302 tests OK.
- **Non joués : les tests Postgres** (base non lancée dans ce bac à sable). Le constat 4 ci-dessus reste donc non vérifié sur une vraie base.
