# Remise à jour d'une PR S3 en conflit avec main (20/12)

Ta PR et sa branche sont données dans le message de lancement (`PR=` et `BRANCHE=`). Travaille SUR CETTE BRANCHE, push normal, aucune nouvelle PR, la PR reste en brouillon.

1. `git fetch origin && git checkout $BRANCHE && git merge origin/main`. Résous chaque conflit en gardant À LA FOIS ce que main a ajouté (main a avancé : #4213, #4231, #4233, #4235 fusionnées) et le but de la PR (titre et description : `gh pr view $PR` si `gh` existe, sinon lis les commits avec `git log origin/main..HEAD`).
2. Règles de la section « Avant de pousser » de CONSIGNES.md : anciens textes dans les tests et les instantanés, specs e2e de la page ou de la route jouées avec Playwright.
3. Contrôles : tsc, eslint et prettier des fichiers touchés ; `vitest related --run` ; `tests/unit/ci` en entier.
4. Si la PR touche un test e2e ou une page couverte par un e2e, joue ces specs.
5. Ne change PAS le comportement voulu par la PR. Une incohérence avec une décision récente de Will (CONSIGNES et la description de la PR) : corrige-la a minima et dis-le dans le rapport.
6. Rapport sur `verdict/maj-$PR` (`RAPPORT.md`) : sha poussé, conflits et choix faits, tests joués et résultats réels, ce qui reste à faire (rien = « prête »).

Cas particuliers :
- #4219 : le rouge « Tests unitaires ciblés (PR pages) » vient de poppler-utils absent dans `ci.yml`. Une autre session corrige `ci.yml` ; NE TOUCHE PAS `ci.yml`.
- #4215 : si le parcours 31 est déjà entièrement inclus dans main (fusion de #4213), écris-le dans le rapport, ne pousse rien, et dis « à fermer ».
