# Verdict CARTE-10 (branche `claude/carte-zoom`, commit 45d80cfc)

1. **Cliquet RGPD** : plus aucun `.delete(` dans `ZoomCarte.tsx` (table des doigts reconstruite sans suppression, fait au commit e64c057c). Test du cliquet et plafond JSON intouchés. Test ajouté : lever un doigt (le doigt levé ne déplace plus rien, celui qui reste glisse).
2. **Bug trouvé en écrivant ce test** : le facteur de pincement était relu après `distance = d`, donc valait 1 (le pincement ne zoomait pas). Corrigé (facteur figé avant la mise à jour d'état).
3. **`docs/pr/CARTE-6.md`** : ligne sur le relèvement 302 → 303 KB ajoutée, telle que demandée.
4. **First Load JS** de `/[locale]/equipe`, gz, `next build --experimental-build-mode compile`, méthode de `scripts/ci/first-load-par-route.mjs`, une passe chacun : **avant (`origin/main` 47402244) 210,1 KB ; après (branche) 210,7 KB (+0,6 KB)**. Les deux dépassent la cible de 75 KB : le dépassement existait déjà. Écrit aussi dans `docs/pr/CARTE-6.md`.
5. Vitest (carte-france, cliquet RGPD, pages-socle) : 70/70 verts. Un seul push, sans `--no-verify`, sans push forcé.
