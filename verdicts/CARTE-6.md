# Verdict CARTE-6 : zoom sur la carte de France

PR brouillon : https://github.com/will383842/axion-ia/pull/4395 (branche `claude/carte-zoom`, partie de `claude/page-generique-gabarit`).

## Fait
- Zoom/déplacement par `viewBox` (×1 à ×6), sans bibliothèque ni réseau ; siège toujours visible.
- Regroupement à l'écran (36 px) en pastilles « N » annoncées ; clic = cadrage du groupe ; couronne de la même ville écartée dès ×3.
- Boutons Zoomer / Dézoomer / Vue d'ensemble, focus visible, mouvement réduit respecté.
- Sans JavaScript : rendu serveur et liens vers la liste par région inchangés.
- Défilement : `pan-y` à ×1 ; molette seule après un appui sur la carte (Ctrl/⌘ + molette sinon).

## Tests
- `zoom-carte.spec.tsx` : 13 tests verts ; dossier `carte-france` : 38/38 ; Prettier et ESLint propres.
- `tsc` complet : un premier passage n'a rien signalé ; le passage final a été tué par manque de mémoire (non rejoué, la CI fait foi).

## Mesure First Load (avant/après)
- `next build` NON lancé (mémoire partagée limitée) : pas de mesure par route.
- Estimation esbuild + gzip : chargeur +0,48 Ko gz sur les routes avec la carte ; îlot ~2,4 Ko gz chargé à la demande, hors First Load. À confirmer par `pnpm pre-pr` / `bundle:check`.
- CLS : boutons en superposition absolue, rien n'est inséré dans le flux ; non mesuré en navigateur.

## Réserves
- Non vérifié visuellement dans un navigateur (pincement tactile, fiches coupées au bord en zoom).
- Branche à rebaser sur `main` après fusion de CARTE-5. Aucune commande refusée.
