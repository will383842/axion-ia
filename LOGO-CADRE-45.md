# LOGO-CADRE-45 : le logo des photos -l2 est coupé par le cadre (urgent)

Crée une branche `fix/logo-photo-cadre-4-5` à partir de origin/main, puis ouvre une PR vers main, titre « fix(equipe): le logo des photos n'est plus rogné ».

## Constat (Chrome à 1440 px, page d'un collaborateur publié)
La photo -l2 fait 360x450 (rapport 4/5). Elle s'affiche dans un cadre de 340x377 (rapport environ 0,90), en `object-fit: cover`, `object-position: 50% 0`. L'image est agrandie à 340x425 et ses 48 px du bas sont rognés. Le logo, en bas à droite, est COUPÉ.

## À faire
1. Partout où une photo -l2 ENTIÈRE est affichée, le cadre prend le rapport exact de la photo : `aspect-ratio: 4/5`. Cela vaut pour le haut de la fiche (HeroCollaborateur : modification minimale), les cartes du hub `/fr/equipe` et les cartes des villes et des hubs par type. Si un design impose un autre rapport, utilise `object-position: 50% 100%` ou `object-fit: contain`. Le logo doit toujours être ENTIER. Ne touche pas `FicheWilliams.tsx` (la photo du fondateur n'a pas de logo).
2. Vignettes carrées 256x256 (affichées à 28, 64 et 200 px) : lis `photo-variantes`, `photo-adresse.ts` et `photo-logo.ts`, puis vérifie si le logo y est incrusté et coupé.
   - S'il l'est, sers ces vignettes carrées SANS logo. Un logo à moitié coupé est pire que pas de logo, et le logo reste sur les grandes variantes 4/5 que lisent Google Images et Bing Images.
   - Garde les adresses cohérentes (sitemap, JSON-LD et OG pointent vers une grande variante).
   - Écris ton choix dans le rapport.
3. Ajoute un test qui garde ce rapport : le cadre et la variante affichée ont le même rapport (4/5), ou bien l'ancrage du bas est présent. Il doit échouer si l'on remet `aspect-ratio` à 0,90 avec l'ancrage en haut.
4. Vérifie à 1440 px et à 390 px, avec Playwright en local si c'est possible : le bas de l'image (le logo) est dans le cadre visible. Sinon, fais un test de rendu sur les classes et les styles.
5. Lance vitest sur `src/lib/equipe`, `src/app/[locale]/equipe`, `src/components` (fichiers touchés) et `tests/unit/seo`, puis tsc, Prettier et ESLint. Fais UNE poussée, jamais `--no-verify`. Passe la PR prête (`gh pr ready`). Si le garde-fou de file refuse, laisse-la en brouillon et dis-le.
6. Si un plugin ou un hook refuse un appel : ne contourne pas, arrête-toi et dis-le.
7. Rapport dans `verdict/logo-cadre-45`, fichier RAPPORT.md : le numéro de la PR, la tête poussée, les fichiers touchés, le choix fait pour les vignettes, les résultats réels.
N'écris aucun nom de personne dans les commits, la PR ou les tests.
