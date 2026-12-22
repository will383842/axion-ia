# LOCAL-7 — correctif relecture #4410

FAIT. Commit 6d93e3883a sur claude/local-souplesse-tests (poussé une seule fois).
Correctif : un mot complément (« entreprises », « emploi ») n'est neutralisé que s'il suit de près (≤ 10 caractères) le mot propre de l'indicateur, ou s'il est suivi d'une forme dérivée (« entreprises créées »). Même règle pour porteMot.
Cas ajoutés : « 95 000 entreprises » ACCEPTÉ ; « 120 000 emplois salariés » ACCEPTÉ ; offres d'emploi à chiffre faux REFUSÉ ; complément hors phrase (reste du bloc) ACCEPTÉ ; « 5 000 entreprises créées » REFUSÉ avec le motif exact chiffre_plusieurs_valeurs_pour_l_indicateur.
Essai rouge : avec l'ancien filtre, 3 tests rougissent (95 000 entreprises, 120 000 emplois salariés, complément hors phrase). Correctif remis : tout vert.
Tests : 351 verts sur 351 dans fiche-departement. tsc --noEmit vert (hooks de commit passés, avec plus de mémoire Node).
