## Lot 3 — cartes des articles en vert, illustration de rubrique

**Dépend du lot 0** : cette branche embarque `src/lib/images` tel que sur `origin/feat/images-systeme-lot0-v2` (récupéré par `git checkout origin/feat/images-systeme-lot0-v2 -- src/lib/images`). Si le lot 0 est fusionné d'abord, ces fichiers disparaissent du diff ; seules deux retouches y sont propres au lot 3 : la touche `vert` dans `charte.ts` et le gabarit `roles/article.tsx`.

### Ce qui change

- **Touche `vert`** (vert profond `#1c5b38`, § 5.1) dans `charte.ts` ; le rôle `article` l'utilise pour **toutes** les rubriques, avec un motif propre à chaque rubrique (`MOTIF_PAR_RUBRIQUE`).
- **Route `/api/og/article/[rubrique]`** (runtime `nodejs`, statique, 9 images au total, aucun texte libre, aucune base, aucun import de `@/env` ni `@/lib/brand`). Rubrique inconnue → rubrique « generale ».
- **Modèle commun à tous les collaborateurs** : `illustration-rubrique.ts` ; titre = libellé de la rubrique, auteur = « L'équipe Axion-IA.com », jamais une personne.
- **Cartes du blog** (`BlogArticleCard`) : l'illustration de rubrique remplace la photo Unsplash ; même boîte 16/10 (CLS = 0), `alt` soigné.
- **Image de partage** (`og-image-article.ts`) : surcharge console d'abord, puis l'illustration de rubrique (1200×675, dimensions déclarées). Plus de hero hotlinkée ni d'image rapatriée. `/actualites/[slug]` transmet maintenant la catégorie.
- **Inchangé** : les photos du contenu d'un article (hero dans la page, images du corps, JSON-LD `ImageObject`) restent celles de la banque d'images de la marque.

### À retirer dans 30 jours (NON supprimés ici)

- `src/content/og-blog-manifest.ts` (n'est plus lu par le code, seulement par ses tests)
- `scripts/og/rapatrier-heros-blog.ts`
- `public/og/blog/` (134 fichiers)
- et, avec eux, `src/lib/seo/__tests__/og-blog-rapatrie.spec.ts` (garde sur les fichiers rapatriés)

### Tests

- Nouveaux : `src/lib/images/__tests__/illustration-rubrique.spec.ts` (contraste, PNG 1200×675 < 300 Ko, catégories → rubriques), `src/app/api/og/article/__tests__/route.spec.ts`.
- Adaptés : `og-image-article.spec.ts`, `og-blog-rapatrie.spec.ts`, `tests/unit/blog/hub-blog-maquette.spec.tsx`.
- `pnpm vitest run src/lib/images src/lib/seo/__tests__ tests/unit/blog src/app/api/og/article` vert ; `pnpm typecheck` vert (avec `--max-old-space-size=12288`) ; ESLint sans erreur.

### À savoir

- `package.json`, `scripts/` et `.github/` non touchés. Pas de changement de `pnpm-lock.yaml`.
- Les cartes d'article sont rendues en `unoptimized` (PNG déjà dimensionné, cache `s-maxage` d'une semaine) pour ne pas passer par `/_next/image`.
- Cadre : il fallait interpréter « cartes en vert » ; j'ai retenu la famille verte de la charte pour tous les articles. À corriger si l'intention était autre.
