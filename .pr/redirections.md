# Redirections 301 des anciens visuels de partage vers les cartes /api/og

## Ce que fait la PR

- `src/lib/redirections/anciens-visuels.ts` : 134 images du manifeste blog (`/og/blog/*.webp`), 2 images de pages (`/og/pages/*.png`) sont redirigés en **301** vers `/api/og?title=…`.
- Branché dans `redirects()` de `next.config.ts` (3 lignes) : aucun coût proxy, aucun changement de bundle.
- **Aucun fichier supprimé.**
- Module `src/lib/images` récupéré de `origin/feat/images-systeme-lot0-v2` (lot 0, non branché).
- Test : `src/lib/redirections/__tests__/anciens-visuels.spec.ts` (couverture complète, 301, destination `/api/og` valide, titre ≤ 140, pas de doublon ni de chaîne, fichiers toujours présents, vocabulaire sans « réseau » ni « apporteur »).

## À savoir

- Seule route de carte existante : `/api/og?title=`. Les routes signées `/api/images/*` du lot 0 ne sont pas encore servies (lot 1a), donc non ciblées.
- Les titres du blog sont en base, pas dans le dépôt : le titre de la carte est **dérivé du slug** (sigles en capitales, sans accents). Repli lisible, à remplacer par le vrai titre quand une route `/api/og/blog/<slug>` existera.
- Les pages continuent de citer ces anciennes adresses dans leurs métadonnées : l'aperçu suit désormais un saut 301.
- **Jpg du Tour de France NON redirigés** : `src/app/tour-france-ia/{opengraph,twitter}-image.jpg` sont des fichiers de convention Next sous une racine d'app, que `tests/unit/redirects/un-seul-saut.spec.ts` interdit de recouvrir (et le proxy porte la règle 0-TDF). Fichiers conservés, adresses inchangées.
- Garde `un-seul-saut.spec.ts` : plafond du nombre de règles relevé de 450 à 480 (+136 règles fermées). Ce n'est pas un plafond de bundle.

## Vérifications

- Vitest `src/lib/redirections`, `src/lib/seo`, `src/lib/images` : verts. ESLint et Prettier : OK.
- `pnpm typecheck` : **non joué**, arrêt mémoire (Node abort, code 134) dans cet environnement.
- `pnpm-lock.yaml` : non modifié.
