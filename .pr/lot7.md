# Lot 7 — galerie d'images régénérée avec les cartes du système

- Module `src/lib/images` repris de `origin/feat/images-systeme-lot0-v2` (rien d'autre : ni `package.json`, ni `scripts/`, ni `.github`).
- `galerie.ts` + `regenerer-galerie.ts` : chaque fichier de `public/images` (`.webp`, `.avif`, `-thumb.webp`) est réécrit **au même slug et aux mêmes dimensions** (format du système le plus proche, complété en ivoire). Villes : carte « ville » au nom accentué ; autres : carte « service » au titre du thème de la galerie.
- Conservées telles quelles : photos de personnes (fondateur, équipes, groupes) et logos/icônes. Aucune photo de collaborateur ajoutée, aucun prix ni client.
- Test `galerie.spec.ts` : toutes les cartes passent les règles (pas de chiffre, prix, mot interdit).
- Vitest ciblé (images, galerie, image-bank) 812 verts ; typecheck, ESLint, Prettier OK.

## À savoir
- Les titres sont génériques (thème ou rubrique) : plusieurs images partagent la même carte. À affiner par Will.
- Les images masquées par #3730 le restent (`images-masquees.ts` non touché) : leur nouveau visuel est propre, démasquer est une décision de Will.
- `pnpm-lock.yaml` : non touché. Poids de `public/images` : 37 Mo. Rendu relu à l'œil sur 1 carte « ville » seulement.
