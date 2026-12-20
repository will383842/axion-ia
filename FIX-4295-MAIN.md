# FIX-4295-MAIN : remettre #4295 sur main (branche fix/logo-l2-partout)

#4247 a été fusionnée en squash dans main. #4295, qui en partait, est donc en CONFLIT avec main.

1. Lance `git merge origin/main`. Pour tout ce qui vient de #4247, la version de main fait foi. Garde les apports propres à #4295 (voir `gh pr diff 4295 -R will383842/axion-ia`) :
   - lecture unique de `equipe.logo_photo`, passée aux appelants : contrôle de publication, hubs, llms, OG, kit réseaux, liste studio, page de contact, dossier d'examen ;
   - tests des deux états.
2. Joue `pnpm vitest run src/lib/equipe src/server/equipe src/app/[locale]/equipe src/server/content-gen/pages-collaborateurs src/app/api src/app/sitemaps tests/unit/seo`, puis tsc, ESLint et Prettier. Tout doit être vert.
3. Fais UNE poussée, jamais `--no-verify`. Laisse la PR en brouillon.
4. Rapport dans `verdict/fix-4295-main`, fichier RAPPORT.md : la tête poussée et les résultats réels.
