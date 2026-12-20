# FIX-4252-MAIN : remettre #4252 sur main (branche claude/suivi-4213-tests-verrou)

#4230 est fusionnée dans main (squash). La branche de #4252 contenait une ANCIENNE version de la branche de #4230.
Il y a 2 conflits avec main :
- `src/features/unified-contact/traiter.ts` ;
- `tests/e2e/apporteurs-ui/27-demandes-depuis-page.spec.ts`.

## À faire
1. `git merge origin/main`. Pour chaque conflit, la version de main fait foi pour ce qui vient de #4230 : `repliAxion`, formulaire court v2027 (`court`/`unifiedContactSchemaCourt`), et test 27(h) adapté à `FormulaireContactCourt` (`#f-nom`, `#f-mail`, `#f-msg`, bouton « Envoyer ma demande »). Garde UNIQUEMENT les apports propres à #4252, après les avoir identifiés avec `gh pr diff 4252 -R will383842/axion-ia` et en les comparant à #4230.
2. Lis les échecs de la dernière CI de la PR (`gh pr checks 4252`, puis `gh run view <id> --log-failed`) : Gate A couverture et Gate B. Corrige ceux qui viennent du code de la PR. S'ils venaient de l'ancienne branche de #4230, vérifie qu'ils disparaissent après la fusion.
3. Joue `pnpm vitest run src/features/unified-contact src/lib/equipe src/server/equipe src/app/[locale]/equipe tests/unit/ci`, puis tsc, ESLint et Prettier. Tout doit être VERT.
4. Fais UNE poussée, jamais `--no-verify`.
5. Rapport dans `verdict/fix-4252-main`, fichier RAPPORT.md : la tête poussée, la résolution de chaque conflit, ce qui reste propre à #4252, les résultats réels.
