BON AVEC RÉSERVES (provisoire : build, poids de la console et parcours 31 pas encore joués) — tête `6afc133b3a` (branche `claude/appel-avant-allumage`, PR #4213, brouillon, non passée « prête »)

## Fait

- **A1, A2, A3 et mineurs 1 à 4, 6** : déjà dans `f7205b7d69` (session précédente), relus ici. Mineur 5 : noté dans `docs/runbooks/allumer-la-reception-appel.md`.
- **A4** : trois cas en vraie base dans `avenant-appel-postgres.spec.ts` : verrou (la requête qui attend est bien le `FOR UPDATE`), avenant de contrat enregistré pendant l'acceptation (refus « contrat changé », rien d'écrit, une alerte, aucune notification), deux acceptations simultanées (une acceptation, une notification, « ok » pour les deux), plus un cas « avenant validé pendant l'attente du verrou » (résultat cohérent).
- **Parcours 31 réuni** : les trois fichiers de #4215 ramenés (le fichier `monde-demandes.ts` en gardant la modification de la branche).
- **Défauts du parcours 31** : (1) le résultat d'une attribution reste lu et reçoit le focus après le rafraîchissement de la fiche ; (2) le bouton fait 44 px (style en ligne) ; (3) une demande attribuée par l'équipe affiche « Attribuée à un apporteur » quel que soit son régime. Les deux `test.fixme` sont devenus des tests normaux.
- **Tests de la branche remis d'aplomb** : 8 tests unitaires et 6 tests Postgres écrits sur l'ancienne règle d'envoi ont été alignés sur la règle décidée (aucune assertion affaiblie).

## Joué (résultats réels)

- tsc (crochet de commit) : propre. Prettier : propre. ESLint des fichiers changés : propre.
- Unitaires des dossiers touchés : 218 fichiers verts après correction.
- `tests/unit/ci`, `tests/unit/e2e-harness` (dont `delai-interne-sous-le-budget`), `structure-document`, `rate-limit`, `limites-connexion-admin`, cliquets d'e-mails : 346 fichiers verts, 4890 tests.
- Postgres : les 15 fichiers `tests/integration/apporteurs/*appel*` (dont `rattrapage-emails-appel-postgres`) : 326 tests verts.
- Gardes retirées une fois puis remises : `FOR UPDATE` (cas verrou rouge), relecture du contrat dans la transaction (cas avenant rouge), étiquette « attribuée » et hauteur du bouton (tests rouges), saut du rattrapage sans offre (test rouge).

## Pas encore joué

À compléter : build, `bundle:check`, parcours 31.
