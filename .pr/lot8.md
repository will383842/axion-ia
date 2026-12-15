# feat(images): lot 8, formats du kit réseaux sociaux générés par le module

## Contenu

- `src/lib/images/kit.ts` : les cinq formats du kit (1080×1080, 1080×1350, 1080×1920, 1000×1500, 1280×720), retrouvables par identifiant (`carre`, `portrait-4-5`, `story`, `epingle`, `miniature`), nom du module ou dimensions. `rendreImageKit` rend n'importe quel rôle dans ces formats avec **un poids borné à 300 Ko** : PNG brut, sinon PNG à palette, sinon JPEG. Les images à photo pesaient 1 à 2 Mo en PNG brut (mesuré : `article/photo` story 1,9 Mo). `imageObjetKit` produit l'`ImageObject` (dimensions, texte alternatif).
- `src/app/api/og/kit/[format]/route.ts` : route `nodejs` sous `/api/og/`, mêmes URL signées que le module (signature invalide : carte « marque » neutre).
- Tests : `src/lib/images/__tests__/kit.spec.ts` (dimensions exactes, ≤ 300 Ko avec photo, alt, ImageObject) et `.../reseaux/__tests__/anciens-identifiants.spec.ts` (`idVisuelActuel` : les anciens identifiants `banniere-ordinateur` / `banniere-telephone` mènent toujours au fichier actuel, sans 404).

## Choix

- Le module `src/lib/images` vient de `origin/feat/images-systeme-lot0-v2` (checkout seul, non modifié) ; `idVisuelActuel` et `zones.ts` du kit existant sont inchangés.
- Le kit existant (gabarits satori propres) n'est pas rebranché : cette PR ajoute les formats du module, sans toucher aux visuels déjà servis.
- `CHEMIN_IMAGES` du module vaut encore `/api/images` (lot 0) : la route de cette PR est sous `/api/og/`, comme demandé ; l'alignement du chemin de `urlImage` reste à faire.
- Pas de prix ni montant, pas le mot « réseau » dans les images, flex seulement (rien de neuf côté gabarits).

## Vérifié

- `pnpm vitest run src/lib/images` : 108 tests verts ; test d'identifiants : 5 verts ; ESLint propre sur les fichiers touchés ; Prettier appliqué.
- ⚠️ `pnpm typecheck` complet : **mémoire saturée** (OOM, même à 8 Go) dans ce bac à sable, non joué ; à confirmer par la CI.
- `pnpm-lock.yaml` : non touché.
