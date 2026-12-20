# PR #4231 (branche `claude/pages-sans-contact-direct`) : 2 tests e2e rouges en CI (Gate B tranche 3)

Push normal sur la MÊME branche, sans force. D'abord `git merge origin/main` (ou rebase si propre) pour reprendre #4213 et #4233 déjà fusionnées.
Tests rouges :
1. `tests/e2e/apporteurs-ui/27-demandes-depuis-page.spec.ts:352` « (j) interrupteurs éteints : aucune trace du parcours à l'écran ».
2. `tests/e2e/apporteurs-ui/02-declaration.spec.ts:103` « 2.4 doublon d'un AUTRE apporteur ».
Journal : `gh run view <id> --log-failed` du dernier run « Gate B · tranche 3 » de la PR (si gh indisponible, lis le test et le diff).
Pour chacun : trouve la CAUSE (changement de texte, de bouton ou de structure de page dans cette PR, ou test fragile sans rapport). Si c'est la PR : corrige le CODE quand le comportement est faux, le TEST seulement quand il vise un ancien texte et que le nouveau comportement est celui voulu (décisions de Will du 20/12 : aucun contact direct avec le collaborateur, page claire, Axion-IA.com reçoit tout en double ; aucune trace quand les interrupteurs sont éteints). Si sans rapport : explique-le avec preuve, ne touche à rien.
Joue ces deux fichiers Playwright si l'environnement le permet ; sinon tests unitaires ciblés, tsc, ESLint. Ne touche pas `HeroCollaborateur.tsx` hors du strict nécessaire, ni `src/lib/refonte`, ni `**/v2027`.
Rapport : `verdict/corr-4231-e2e:RAPPORT.md` ; si refusé, ton compte rendu final suffit.
