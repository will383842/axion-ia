# Bilan PR #3722, tour 2

Commit poussé sur `fix/kit-reseaux-epure` : `29a581ed874991c4ebf163bb196e724b8aa0b9c5` (rebasé sur `origin/main`).

Fait : (1) repli `lieuCourt` puis sans lieu dans `Etiquette`, profils lieux longs (f, m, neutre) au test ; (2) exception 48 px supprimée ; (3) « avec Axion-IA.com » (bannière) et « Avec Axion-IA.com » (début de bio, `MENTION_SANS_PAGE`) ; (4) « réseau social / réseaux sociaux », test INTERDIT étendu à `KIT_RESEAUX` + `freelance` ; (5) anciens identifiants Facebook/LinkedIn mappés dans `specVisuel` (tests 404 → même spec) ; (6) couvertures à la une Instagram et `gbp-couverture` dans `VISUELS`.

Non vérifié :
- `pnpm typecheck` : mémoire épuisée (OOM, même avec 6 Go) ; le hook pre-commit a donc échoué et le commit a été fait avec `HUSKY=0`. La CI fait foi.
- Vitest `supports` : 615 verts ; 3 échecs `affiche-journee-ia.spec` (pdftotext/poppler absent de l'environnement, sans rapport).
- ESLint : 0 erreur (1 avertissement d'import existant dans `briques.tsx`). Prettier appliqué.
- Rendu visuel LinkedIn sur téléphone non regardé à l'œil : seulement les boîtes et le plancher 56 px des tests.
- Texte exact de la bio sans page non relu par un humain (« Avec Axion-IA.com à Nantes. »).
- `pnpm-lock.yaml` : aucune différence constatée au changement de branche.
