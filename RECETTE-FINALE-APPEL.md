# Tâche : contre-vérification finale du lot groupé « appel réel » (PR #4186)

Branche relue : `claude/appel-assemblage`, tête attendue `07280b072c` ou plus récente (cite la tête exacte). Ne pousse JAMAIS sur cette branche. Corrections : branche `claude/appel-recette-finale` (créée depuis la tête relue, PR en brouillon avec base `claude/appel-assemblage`). Une autre routine travaille en même temps sur `claude/appel-besoin` (fichiers `construire-appel.ts`, `lecture.ts`, `textes-appel.ts`, `CarteAppel.tsx`) : ne les modifie que pour un défaut bloquant, et dis-le.

## A. Cohérence de l'assemblage
Plusieurs branches ont été réunies. Cherche ce que chacune supposait et que l'autre a changé : mêmes fonctions, mêmes états (`appel_etat`, `regime`, `issue`), mêmes textes, imports morts, doubles gardes, ordre des verrous (entreprise puis demande), effets après la transaction. Points précis à trancher par lecture ET test :
1. Une demande close parce qu'un autre a déclaré l'entreprise (`close_autre`) s'affiche comme TERMINÉE dans la file de l'équipe, et plus aucune tâche de fond n'agit dessus (courrier, rappel, reprise).
2. `confirmeeAt` antérieur à `recueAt` : aucun calcul de délai ou d'argent faussé.
3. Interrupteurs éteints : aucune écriture `appel_v4`, aucun courrier nouveau, aucun écran changé par rapport à `main`.
4. Le constat « aucun échange » posé depuis un autre écran ne met pas fin à une attribution décidée par l'équipe.
5. Le téléphone n'est montré que si le client a accepté d'être rappelé ; sinon l'écran propose d'écrire.

## B. Tests
Fichiers touchés contre `origin/main` (unitaires, par petits lots), TOUS les tests Postgres liés (vraie base locale), `tests/unit/ci`, tsc, eslint, prettier, contrôle des poids. Note les tests Postgres qu'aucune étape de `ci.yml` ne lance (ne modifie pas `ci.yml`).

## C. Parcours par l'interface (Playwright, base locale, application construite)
Joue d'abord `05-commissions` en entier, puis 27, 28, 29, puis les parcours non encore joués (06 à 10, 12 à 15, 18 à 20, 23 à 26, 00). Puis, interrupteurs allumés dans la base de test seulement : prise puis contact ; essai puis prolongation ; délai dépassé ; offre en pause ; attribution forcée par l'équipe ; déclaration par un autre pendant l'option ; mobile 360 px et clavier seul. Un échec : dis s'il existe aussi sur `main` (preuve).

## D. Œil novice
Relis chaque écran touché comme quelqu'un qui découvre l'outil : un seul bouton principal, aucun mot technique ou juridique, résultat visible après chaque clic, aucune promesse fausse.

Corrige toi-même ce qui est simple et sûr, avec un test qui rougit sans le correctif. Le reste : décris-le sans détail exploitable (dépôt public).

Verdict : branche `verdict/appel-recette-finale`, fichier `VERDICT.md` : BON / BON AVEC RÉSERVES / À CORRIGER, tête, joué / non joué, défauts par gravité. Pousse une première version du verdict dès la fin de A et B, puis complète-la.
