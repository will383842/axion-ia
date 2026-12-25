## Quoi

Zoom sur la carte de France unique (accueil, `/fr/equipe`, fiches) : pastilles regroupées en vue d'ensemble, détail au zoom.

- Zoom et déplacement par `viewBox` du SVG ; aucune bibliothèque, aucune tuile, aucune requête. Bornes : vue d'ensemble (×1) à ×6. Le siège reste visible et repéré.
- Regroupement par distance à l'écran (36 px), recalculé à chaque vue ; la pastille affiche le nombre, son clic cadre le groupe. Les personnes d'une même ville sont écartées en couronne à partir de ×3. Les anciennes couronnes serveur (`bulle2`, `couronne`) sont masquées une fois l'îlot actif ; sans JavaScript, le rendu serveur et les liens vers la liste par région sont inchangés.
- Boutons « Zoomer », « Dézoomer », « Vue d'ensemble » (clavier, focus visible), pastilles annoncées (« 3 collaborateurs autour de … »), `prefers-reduced-motion` respecté.
- Défilement : à ×1 la carte déclare `touch-action: pan-y` (le doigt fait défiler la page) ; la molette seule ne zoome qu'après un appui sur la carte (Ctrl/⌘ + molette sinon) ; le déplacement à un doigt n'existe qu'une fois zoomé.
- Performance : le rendu serveur reste la vue d'ensemble ; `ChargeurZoom` (~0,5 Ko gz) ne charge `ZoomCarte` (~2,4 Ko gz + logique) qu'à l'arrivée dans l'écran ou à la première interaction. Boutons en superposition absolue : CLS 0.

## Poids

- Cliquet des page chunks publics relevé de 302 à 303 KB : la page dépassait déjà la limite de 0,8 à 1 kB, l'îlot du zoom est chargé à la demande (`ChargeurZoom`) et aucun gain sûr n'a été trouvé (décision de Will du 14/12 sur les relèvements de 1 à 2 KB).
- First Load JS de `/[locale]/equipe` (liste Équipe, porte la carte), gz, mesuré avec `next build --experimental-build-mode compile` et la méthode de `scripts/ci/first-load-par-route.mjs` (racine + chunks de la page et des layouts) : **210,1 KB sur `origin/main` (47402244), 210,7 KB sur cette branche (+0,6 KB)**. Les deux sont au-dessus de la cible de 75 KB : le dépassement existait avant cette PR (c'est le « shell partagé » de la dette ouverte) ; la PR y ajoute 0,6 KB. Une seule passe : les octets se lisent sur une passe.

## Tests

`src/components/carte-france/__tests__/zoom-carte.spec.tsx` : regroupement (2 points proches → pastille « 2 », zoom → 2 points), bornes, clavier, repli sans JavaScript, lever un doigt après un pincement (la table des doigts est reconstruite sans appel de suppression : le cliquet RGPD compte tout `.delete(`).

## Base

Branche partie de `claude/page-generique-gabarit` (CARTE-5) : à rebaser sur `main` après sa fusion.

## Correction au passage

Le facteur de pincement est figé avant la mise à jour d'état : l'ancienne écriture le relisait après `distance = d`, donc valait 1 (le pincement ne zoomait pas).
