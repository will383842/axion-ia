# CARTE-7 : verdict

Branche corrigée : `claude/carte-zoom` (commit 5eb647c2), poussée.

## Fait

1. Plus personne d'inaccessible : la couronne s'agrandit avec le nombre de personnes (au-delà du seuil de regroupement) ; une pastille qui ne peut plus se scinder (points confondus, ou zoom maximum) devient un lien vers la liste de la ville ; une ville sans point serveur (« +N ») reçoit un lien de ville, jamais masqué.
2. `touche` remis à false sur `pointerleave` et `blur`.
3. `setPointerCapture` au `pointerdown` ; `doigts` vidé sur `pointerup`, `pointercancel`, `lostpointercapture`.
4. Flèches : déplacent la carte zoomée (focus sur la carte, `tabindex` posé seulement une fois zoomé) ; Tab n'est jamais capté.
5. Étiquettes de ville visibles à ×1, masquées seulement une fois zoomé.
   Ajout : commentaires `// use-client:` exigés par la garde du dépôt (ZoomCarte, ChargeurZoom). `NoyauCarte.tsx`, `FicheWilliams.tsx`, `HeroCollaborateur.tsx` : non touchés.

## Tests réels

`vitest run src/components/carte-france` : 4 fichiers, 46 tests verts (dont 9 nouveaux : 5 personnes même ville à ×1 et au zoom max, ville « +N », étiquettes, molette, capture, flèches/Tab). ESLint et Prettier verts, `tsc --noEmit` vert (hook pre-commit).

## Incertain

- Pas de navigateur réel : capture du pointeur, pincement et molette vérifiés en jsdom seulement (jsdom n'a pas de `pointerId`).
- Les couronnes très peuplées (> ~12 personnes) deviennent larges et peuvent déborder sur une ville voisine.
- Le `tabindex` posé sur le cadre ajoute un arrêt de tabulation quand la carte est zoomée.
