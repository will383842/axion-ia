# Lot 6 — icônes et manifeste

Branche : `feat/images-lot6-icones-manifeste`.

## Ce qui change
- `src/app/favicon.ico` : régénéré en 16/32/48 depuis `icon.png`. L'ancien était un **rond** ; le fichier officiel d'icône d'appli est un carré aux coins arrondis.
- `public/icons/icon-512.png` : icône 512 du manifeste.
- `src/app/manifest.ts` : icône 512 déclarée, `theme_color` encre `#14100e`. Le doublon maskable de `apple-icon.png` est retiré (180 px ne convient pas à un masque).
- Inchangés, déjà identiques au fichier officiel (empreintes vérifiées) : `icon.png` (192) et `apple-icon.png` (180, apple-touch-icon).
- Test : `tests/unit/icones/icones-et-manifeste.spec.ts` (empreintes officielles, tailles, dérivation du 512 et du favicon, manifeste, vocabulaire, poids).

## À savoir
- Source officielle disponible en 192 px seulement : le 512 est un **agrandissement** (lanczos3) de ce fichier, donc un peu doux. Un fichier maître de 512 px ou plus améliorerait le rendu ; le test le remplacera tel quel s'il garde la dérivation, sinon à adapter.
- `themeColor` du viewport dans `src/app/[locale]/layout.tsx` reste terracotta `#c24a1b` (hors consigne : barre du navigateur). À trancher.
- Budget JS : aucun JavaScript ajouté (fichiers statiques seulement).
- Non joué ici : `pnpm typecheck` (mémoire insuffisante, abandon du processus). Lint et Vitest ciblés verts. `pnpm-lock.yaml` non touché.
