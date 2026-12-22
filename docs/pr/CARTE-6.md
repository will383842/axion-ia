## Quoi

Zoom sur la carte de France unique (accueil, `/fr/equipe`, fiches) : pastilles regroupées en vue d'ensemble, détail au zoom.

- Zoom et déplacement par `viewBox` du SVG ; aucune bibliothèque, aucune tuile, aucune requête. Bornes : vue d'ensemble (×1) à ×6. Le siège reste visible et repéré.
- Regroupement par distance à l'écran (36 px), recalculé à chaque vue ; la pastille affiche le nombre, son clic cadre le groupe. Les personnes d'une même ville sont écartées en couronne à partir de ×3. Les anciennes couronnes serveur (`bulle2`, `couronne`) sont masquées une fois l'îlot actif ; sans JavaScript, le rendu serveur et les liens vers la liste par région sont inchangés.
- Boutons « Zoomer », « Dézoomer », « Vue d'ensemble » (clavier, focus visible), pastilles annoncées (« 3 collaborateurs autour de … »), `prefers-reduced-motion` respecté.
- Défilement : à ×1 la carte déclare `touch-action: pan-y` (le doigt fait défiler la page) ; la molette seule ne zoome qu'après un appui sur la carte (Ctrl/⌘ + molette sinon) ; le déplacement à un doigt n'existe qu'une fois zoomé.
- Performance : le rendu serveur reste la vue d'ensemble ; `ChargeurZoom` (~0,5 Ko gz) ne charge `ZoomCarte` (~2,4 Ko gz + logique) qu'à l'arrivée dans l'écran ou à la première interaction. Boutons en superposition absolue : CLS 0.

## Tests

`src/components/carte-france/__tests__/zoom-carte.spec.tsx` : regroupement (2 points proches → pastille « 2 », zoom → 2 points), bornes, clavier, repli sans JavaScript.

## Base

Branche partie de `claude/page-generique-gabarit` (CARTE-5) : à rebaser sur `main` après sa fusion.
