# feat(images): lot 2, cartes de partage des pages villes

## Ce que fait la PR

- Récupère le module `src/lib/images` de `origin/feat/images-systeme-lot0-v2` (seul `src/lib/images` ; ni `package.json`, ni `scripts/`, ni `.github`).
- Nouvelle route `/api/og/ville/[slug]` (runtime `nodejs`, polices lues par `readFile`), rôle « ville » du module : « Axion-IA.com à <ville> », département, carte de France en brique. 1200 × 675, texte dans la zone sûre 1200 × 630. Aucune requête base (catalogue statique `getVille`), 404 si le slug est inconnu. Aucun prix, jamais le mot « réseau ».
- `generateMetadata` de la page ville référence cette carte (`og:image`, 1200 × 675, alt dédié).
- Supprime l'ancien `opengraph-image.tsx` (runtime edge, `@vercel/og`) du segment ville.
- Ville et département lisibles même très longs : le nom se coupe après les tirets et sa taille s'ajuste (≥ 30 px) ; le tampon du département réduit au lieu de déborder ; limites du schéma « ville » passées de 40 à 60 caractères. Vérifié à l'image sur « Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson ».
- Tests : `src/app/api/og/ville/[slug]/route.test.ts` (PNG 1200 × 675, 404, ville la plus longue du catalogue, découpe et taille).

## Vérifications

- `vitest run src/app/api/og/ville src/lib/images` : tout vert, sauf un test de lot 0 (`rendu.spec` « format story », 2 027 ms pour un seuil de 2 000 ms) qui a dépassé son chronomètre sous charge ; non lié à ce lot.
- Prettier et ESLint sur les fichiers touchés ; `tsc --noEmit` : propre.

## À savoir

- `pnpm-lock.yaml` : non touché, aucune réinstallation.
- La branche de travail est `feat/images-lot2-villes` (la consigne cite aussi `chore/bilan-lot2` pour ce fichier).
