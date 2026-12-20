BON AVEC RÉSERVES — tête finale `74d173b068` (branche `claude/appel-avant-allumage`, PR #4213, brouillon, non passée « prête »). Réserves : parcours 27 et 29 non rejoués ; seul le parcours 31 a été joué en vrai (Chromium).

## Fait

- **A1, A2, A3 et mineurs 1 à 4, 6** : déjà dans `f7205b7d69` (session précédente), relus. **Mineur 5** : écrit dans `docs/runbooks/allumer-la-reception-appel.md` (le renvoi de l'exemplaire reste possible interrupteur éteint).
- **A4** : quatre cas en vraie base dans `avenant-appel-postgres.spec.ts` : verrou (la requête qui attend est bien le `FOR UPDATE`), avenant de contrat enregistré pendant l'acceptation (refus « contrat changé », rien d'écrit, une alerte, aucune notification), avenant validé pendant l'attente du verrou (résultat cohérent), deux acceptations simultanées (une acceptation, une notification, « ok » pour les deux).
- **Parcours 31 réuni** : les trois fichiers de #4215 ramenés ; la modification de `monde-demandes.ts` de la branche est gardée.
- **Défauts du parcours 31** : (1) le résultat d'une attribution reste lu et reçoit le focus après le rafraîchissement de la fiche (le composant reste monté et ne montre plus que le résultat) ; (2) le bouton fait 44 px (style en ligne : la classe `.admin-button-cta` pose 36 px dans une couche qui bat l'utilitaire) ; (3) une demande attribuée par l'équipe affiche « Attribuée à un apporteur » quel que soit son régime (nouvelle donnée `attribueeParEquipe` de `etat-rappel.ts`, lue dans la file de rappel ; test unitaire dédié). Les deux `test.fixme` sont devenus des tests normaux.
- **Tests de la branche alignés sur la règle décidée** (aucune assertion affaiblie, les cas « éteint » restent, avec ou sans offre posée) : 3 fichiers unitaires et 2 fichiers Postgres écrits sur l'ancienne règle d'envoi (`envois-appel-suivent-la-reception`, `rattrapage-offre-appel`, `reception-en-service`, `appel-messages-gestes-postgres`, `appel-gestes-postgres`). Parcours 31 : `garde_demandes` allumé, comme la règle l'exige.
- Interrupteurs : rien ne change pour un utilisateur tant qu'ils sont éteints. Aucune migration, aucune dépendance, plafonds non relevés.

## Joué (résultats réels)

- `tsc` (crochet de commit, à chaque commit) : propre. Prettier : propre. ESLint des fichiers changés : propre.
- Unitaires des dossiers touchés (`tests/unit/e2e-harness`, `src/server/equipe/demandes`, `src/lib/equipe`, collaborateurs, fiche apporteur, avenant-page) : 8 rouges trouvés (venant de l'ancienne règle d'envoi), tous corrigés ; relancés verts.
- `tests/unit/ci`, `tests/unit/e2e-harness` (dont `delai-interne-sous-le-budget`), `structure-document`, `rate-limit`, `limites-connexion-admin`, cliquets d'e-mails : 346 fichiers verts, 4890 tests.
- Postgres 16 jetable, migrations appliquées, seed, Redis local : les 15 fichiers `tests/integration/apporteurs/*appel*` (dont `rattrapage-emails-appel-postgres` et `avenant-appel-postgres`) : 326 tests verts.
- Poids (`next build --webpack` mode compile, puis `pnpm bundle:check`) : console admin **680,4 kB** pour 683 kB (plafond jamais relevé), public 259,23 kB pour 302 kB, tous les autres seaux sous leur limite.
- Parcours 31, serveur construit en entier (`pnpm build` puis `pnpm start`), Chromium préinstallé, base et Redis locaux : **8 verts sur 8**, aucun `fixme` (2,7 min).
- Gardes retirées une fois, test rouge, puis remises : `FOR UPDATE` (cas verrou), relecture du contrat dans la transaction (cas avenant), étiquette « attribuée » tous régimes, hauteur du bouton, saut du rattrapage sans offre.

## Pas joué

- Parcours 27 et 29 : ils allument `appel_reception` mais laissent `garde_demandes` éteint ; avec la règle des deux interrupteurs, ils sont à vérifier (non rejoués ici). Parcours 30 non rejoué.
- Firefox et WebKit du parcours 31 (navigateurs absents du bac à sable) ; mobile joué par une fenêtre de 390 px dans Chromium.
- `vitest related` complet sur tout le diff (remplacé par les dossiers touchés et les suites ci-dessus) ; suite entière non lancée.
- E-mails réels, 2FA et worker : absents du bac à sable.
