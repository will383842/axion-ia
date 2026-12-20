# Remise à jour de la PR 4252

- Tête poussée sur `claude/suivi-4213-tests-verrou` : `956e38d31a2dbaa2604bfaa99c7924672faef345` (push normal, PR toujours en brouillon).
- Fusions : `origin/claude/repli-axion-sans-apporteur` (#4230), puis `origin/main`. La fusion de main n'a pas eu de conflit.

## Conflits (fusion de #4230)

- `acceptation-appel.ts` : trois zones. Choix : garder la version de la PR (texte rempli et preuve calculés dans la transaction avec l'heure unique de la transaction, refus « texte_modifie » sur échec de remplissage). Le reste venu de #4230 est conservé.
- `avenant-appel-postgres.spec.ts` : deux zones. Choix : garder les tests et nettoyages de la PR (retrait, résiliation, heure unique).

## Contrôles

- tsc : sans erreur. prettier : OK. eslint : sans message sur les deux fichiers.
- `vitest related --run` sur `acceptation-appel.ts` : 2 fichiers, 37 tests verts.
- `tests/unit/ci` en entier : 252 fichiers verts, 1 ignoré, 2292 tests verts.
- NON JOUÉS : les tests Postgres (`tests/integration/apporteurs/avenant-appel-postgres.spec.ts`, base non installée dans cette session) et les autres suites de fin de liste (a11y structure, rate-limit, limites-connexion, délai e2e).
- Specs e2e : la PR ne change ni page ni route ; `tests/e2e/apporteurs-ui/29-parcours-appel-complets.spec.ts` a été fusionné sans conflit, non jouée.

## Reste à faire

Jouer les tests Postgres du verrou avant de passer en « prête » (la CI le fera).
