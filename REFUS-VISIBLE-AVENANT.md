# Rendre visibles les refus des gestes de l'avenant d'appel en console

Point de départ : le commit `1e457514a467e04ad9228b0001f0c2391c9648fb` (tête de `claude/appel-assemblage`, en cours de fusion dans `main`). Crée `claude/appel-refus-visible`, PR BROUILLON vers `main`, titre neutre. Ne pousse JAMAIS sur `claude/appel-assemblage`. Verdict : branche `verdict/appel-refus-visible`, fichier `VERDICT.md`.

## Constat
`console-actions-appel.ts` (fonction `geste`, vers les lignes 76-94) jette le résultat d'un refus (`r.ok === false`) : l'écran reste inchangé, sans explication, alors que le service rend un message clair.

## À faire (test rouge d'abord, code minimal)
1. L'action rend le message du service ; `BlocAvenantAppel.tsx` l'affiche à côté du bouton, annoncé aux lecteurs d'écran (`role="alert"`), et affiche aussi une phrase simple après une réussite. Cela vaut pour TOUS les gestes du bloc.
2. Les messages montrés sont en français simple, sans terme technique (pas d'« empreinte », pas de code) ; si un message du service en contient, traduis-le pour l'écran. Aucune donnée personnelle dans l'adresse de la page.
3. Regarde si d'autres actions de la console ajoutées par ces lots (`git diff origin/main...1e457514a4 -- src/app`) jettent aussi un refus en silence. Corrige celles du même genre, liste-les au verdict.
4. Le parcours `30-avenant-option-appel` gagne un cas : proposition refusée (fiche semée sans `contratSigneSha256`), message visible.

## Limites
La routine de `claude/appel-avant-allumage` travaille sur les mêmes services : regarde son diff avant de commencer et avant de finir, touche le moins de lignes possible, vérifie la réunion par `git merge-tree`. Poids de la console : marge d'environ 4 kB, mesure `pnpm bundle:check`, ne relève pas le plafond. Interrupteurs éteints, aucune migration. Contrôles : tests ciblés, `tests/unit/ci`, types, lint, Prettier, parcours 30. Outils : Read/Grep/Glob pour lire et chercher ; commandes Bash simples, une à la fois. Ne pose jamais de question. Pousse à chaque étape.
