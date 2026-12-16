# Revue d'intégration PR 3757 (fix/qa-mobile-ui) — 2026-12-16

**Verdict : BONNE**

Portée relue : `git diff origin/main...origin/fix/qa-mobile-ui` (5 fichiers), tête 62ebed9. CI : tous les contrôles verts (Gate 0, A, B ×4 tranches, D, verdicts) ; Gate C et coupe-circuits sautés, normal.

## Bloquants : aucun

- **Fil d'Ariane (v1)** : seul le lien est modifié (`-my-3.5 inline-flex min-h-11 min-w-11`). Zone tactile 44 px, marges négatives qui compensent : la hauteur de ligne ne bouge pas, pas de décalage de mise en page attendu. Variante v2 et JSON-LD inchangés. Réserve mineure (non bloquante) : `min-w-11` + `justify-center` peut décaler de quelques px un libellé très court, et sur retour à la ligne les zones tactiles de deux rangées peuvent se chevaucher légèrement. Un coup d'œil visuel sur une page à fil d'Ariane long après déploiement suffit.
- **Images remplacées** (`appel-45-min-gratuit.png`, `guide-ia-2026-gratuit.png`) : toujours 1200 × 628, rien de coupé, textes, logo et cadrage identiques. PNG passés en palette 16 couleurs : le fond photo de `appel` est un peu postérisé (visible en zoom, acceptable en vignette de partage ; poids 684 → 94 Ko). `guide-ia` propre (471 → 68 Ko).
- **Sensible dans le dépôt public** : rien (aucun secret, jeton, e-mail ni donnée personnelle dans le diff ; `.pr/qa-mobile.md` ne contient que des constats de QA).
- `a-propos` : clé React `stat.label` au lieu de `stat.figure`, correct (corrige le doublon « 100 % »).

## Notes
- Si la netteté de la photo de `appel` compte, une palette 64/256 couleurs serait un meilleur compromis ; à Will de juger.
- Défauts 4 à 7 du rapport de QA restent ouverts (hors périmètre de cette PR).
