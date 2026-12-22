# CARTE-11 : verdict

Fusion de `origin/claude/carte-zoom` dans `claude/carte-finitions` (merge, sans rebase ni push forcé). Poussée.

**Conflits** : un seul, `src/components/carte-france/__tests__/zoom-carte.spec.tsx` (fin de fichier). `ZoomCarte.tsx` s'est fusionné sans conflit.

**Choix** : les deux séries de tests sont gardées (cadre sans tabIndex ni aria-label, pastille multi-villes vers `listes-…`, lever un doigt). Le composant a les deux corrections de carte-zoom (pas de `.delete(` ; facteur de pincement figé) et les apports de finitions.
Un correctif de types a été ajouté : `ancreListes?: string | undefined` dans `ZoomCarte.tsx` et `ChargeurZoom.tsx` (`exactOptionalPropertyTypes` faisait échouer `tsc` au pré-commit).

**Aucun `.delete(`** ajouté dans `src/` par la branche (vérifié sur le diff).

**Tests lancés** : `vitest run src/components/carte-france tests/unit/ci/rgpd-les-suppressions-ne-font-que-baisser.spec.ts tests/unit/refonte/pages-socle.spec.tsx` : 6 fichiers, 72 tests verts (avant le correctif de types, qui ne touche que des annotations). `tsc --noEmit` et les hooks de commit passés, sans `--no-verify`.
