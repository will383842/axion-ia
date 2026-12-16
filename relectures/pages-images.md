# Relecture cg/pages-et-images (pages SEO + images d'articles)

**Verdict : BON**

Branche `cg/pages-et-images` = `origin/main` + `cg/pages-seo` + `cg/images-articles`, poussée (commit de test en tête : 986cbeebe8). Pas de PR.

## Fusion

Un seul conflit, `src/app/[locale]/actualites/[slug]/page.tsx` (gabarit v2). Résolu en gardant les deux intentions : structure de `cg/pages-seo` (`LiensCommerciaux`, `faqPageUnique`, `faqJsonLdParLaPage`, JSON-LD de FAQ du corps) et photo de `cg/images-articles` (photo de l'article sinon illustration de rubrique, alt en français). Le sitemap d'images (blog + actualités) et le flux RSS ne se chevauchaient pas.

## Points relus

- **Anciens articles** : la photo est gardée partout (page blog, page actualité, `PhotoArticle`, JSON-LD, sitemap d'images). L'illustration ne sert que si `featuredImage` est vide. Le crédit Unsplash reste affiché pour les photos.
- **JSON-LD** : `image` devient un tableau d'`ImageObject` (16:9, 4:3, 1:1) avec dimensions réelles, crédit et licence, seulement sans photo. Sinon l'objet unique d'avant est inchangé.
- **Sitemap d'images** : URL absolues, un seul bloc `image:image` par page, `image:title` et `image:caption` retirées (dépréciées). Les actualités des 90 derniers jours sont ajoutées. Une illustration relative ne passe pas par `/_next/image`, donc pas de 400.
- **Routes d'image** : `/api/og/article/[rubrique]/[format]` est statique avec `dynamicParams=false` (9 rubriques × 2 formats). Un format inconnu rend 404 et une rubrique inconnue retombe sur « generale ». Pas de requête en base ni d'entrée libre. Cache non versionné, via `rendreImage`.
- **Tests modifiés** : aucun n'est affaibli pour cacher une régression. Les assertions « photo de repli » sont remplacées par l'inverse voulu par la charte v3.4 (illustration de rubrique, aucune `axion-ia-photo-*`). Le test du contrôle d'image est durci (Unsplash devient bloquant). Les tests de retour arrière passent par `HERO_PHOTOS_LEGACY=true`. Le test `sitemap-news` suit le nom de marque « Axion-IA.com ».
- **Contrôle de cohérence** : la barrière d'image bloque désormais l'hôte extérieur, mais la génération ne la lance que si une photo existe. Pas de faux positif sur les nouveaux articles sans photo.

## Correction

Ajout de `src/app/api/og/article/__tests__/route-format.spec.ts` : la route 4x3/1x1 n'avait aucun test (nombre de paramètres, PNG, cache, 404, repli).

## Contrôles lancés

- Vitest ciblé : 78 fichiers, 937 tests verts, plus 4 tests de la nouvelle route.
- `tsc --noEmit` : OK avec `--max-old-space-size=13000` (il sature à 8 Go par défaut).
- ESLint : 0 erreur, 3 avertissements déjà présents (imports de types dans trois tests).
- Prettier : OK.
- `pnpm pre-pr` : arrêté par le typecheck (mémoire). Les gardes statiques (anti-SIREN, anti-hex, use-client, radius) sont OK. Le hook de commit a rejoué les contrôles.

## Non vérifié

- `next build` et `pnpm bundle:check` n'ont pas été lancés, donc le First Load JS n'est pas mesuré. Par lecture, les imports ajoutés côté client (`illustration-article`, `formats`) sont de petites constantes, et le gabarit v2 reste derrière l'import dynamique. Risque jugé faible.
- Le sitemap d'images n'a pas été rendu sur une vraie base (stub). Sa structure XML a été relue, pas exécutée.
