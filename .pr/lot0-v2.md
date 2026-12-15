# Images : lot 0 v2 (reprise de la PR 3727)

Branche : `feat/images-systeme-lot0-v2` (depuis `main`), module `src/lib/images/`.

## Contenu
- Reprise complète du module de la branche `feat/images-systeme-lot0` (tests inclus).
- Le script de planche de contact passe de `scripts/images/` à `src/lib/images/planche-contact.ts` (`scripts/` est en lecture seule dans l'environnement) ; ses couleurs viennent de `charte.ts`.
- Cartes alignées sur la plaquette `docs/images/plaquette-identite-visuelle.html` : fond encre `#14100e`, trame de points, deux lueurs radiales, deux étoiles à 4 branches, logo sur pilule blanche en haut à gauche, titre blanc Manrope 800 (8 mots max) avec un mot coloré souligné, pastille inclinée, côté droit en dégradé 135° de la couleur du rôle (soleil et arches dans les motifs).
- Flex seulement, runtime nodejs, polices par `readFile`, aucun import de `@/env` ni `@/lib/brand`.

## Vérifications
- `pnpm vitest run src/lib/images` : 100/100 verts. (Les tests de durée de rendu échouent si un typecheck tourne en parallèle.)
- ESLint sur `src/lib/images` : propre.
- ⚠️ `pnpm typecheck` n'a pas pu être mené à terme : mémoire insuffisante (même avec 8 Go) dans l'environnement. À faire en CI.
- `pnpm-lock.yaml` : inchangé, aucune réinstallation.

## Limites
- Les rendus PNG n'ont pas été regardés à l'œil ; la planche de contact est à générer pour validation. Le gabarit du fondateur garde sa mise en page propre (texte passé en blanc).
