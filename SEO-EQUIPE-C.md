# SEO-EQUIPE-C : corrections SEO/GEO des pages équipe (audit du 20/12)

Crée une branche `fix/seo-pages-equipe` à partir de origin/main. Ouvre une PR en BROUILLON vers main, titre « fix(equipe): corrections SEO et GEO des pages équipe ».
INTERDIT de toucher : `FicheWilliams.tsx`. Touche `HeroCollaborateur.tsx` le moins possible. Ne touche pas l'adresse du siège ni le nom de l'organisation dans le JSON-LD Organization : une autre fiche s'en charge.
Le point « adresses de photo sur /fr/equipe » est déjà traité par #4295 (fix/logo-l2-partout) : n'y touche pas.
N'écris aucun nom de personne dans les commits, la PR ou les tests : dis « le fondateur » et « un collaborateur ».

1. JSON-LD d'une page collaborateur (Person) : ajoute `worksFor: {"@id":"https://axion-ia.com/#organization"}`. La page du fondateur l'a déjà. Ajoute un test.
2. Portrait du fondateur : aujourd'hui, 3 adresses différentes circulent :
   - le JSON-LD pointe vers `home-founder-william.avif` ;
   - la page et le sitemap pointent vers `axion-ia-williams-jullin-fondateur-portrait.avif` ;
   - la fiche d'un collaborateur pointe vers `equipe-fondateur/williams-jullin-portrait-13-400.avif`.
   Choisis UNE seule source : la constante de la page et du sitemap. Fais-la utiliser partout (JSON-LD, mini-fiche, sitemap). Vérifie que le fichier existe dans `public/`. Ajoute un test qui garde l'unicité.
3. Meta description de `/fr/equipe/williams` : elle est coupée en pleine phrase. Réécris-la en moins de 155 caractères, sur une phrase complète. Règles de texte : toujours « Axion-IA.com » en entier ; Grenoble est le siège, et on dit aussi « partout en France » ; jamais « Aucun gain garanti » ; l'IA est un moyen, pas une fin. Ne change pas « 2026 » ni « start-up ».
4. Points mineurs :
   - `/fr/equipe` : mets un alt descriptif (prénom + métier + ville) sur le grand portrait d'un collaborateur ;
   - `/fr/equipe/williams` : ajoute width et height au portrait, sans toucher `FicheWilliams.tsx`. Si c'est impossible ailleurs, écris-le dans le rapport ;
   - `og:type` = `profile` sur les pages personnes ;
   - lastmod de l'entrée du fondateur dans `equipe.xml` ;
   - la FAQ du fondateur dit « Diagnostic IA » comme premier pas : harmonise en « Journée IA », comme les autres pages, sauf si un texte de pricing.ts dit le contraire.
5. Joue vitest sur `src/lib/equipe`, `src/app/[locale]/equipe`, `src/app/sitemaps` et `tests/unit/seo`, puis tsc, Prettier et ESLint. Fais UNE poussée, jamais `--no-verify`.
6. Si un plugin ou un hook refuse un appel : ne contourne pas, arrête-toi et dis-le.
7. Rapport dans `verdict/seo-equipe-c`, fichier RAPPORT.md : le numéro de la PR, la tête poussée, ce qui est fait point par point, les résultats réels.
