# FIX-4247-D : rapport

Tête poussée sur claude/page-apporteur-claire : c9c33169 (après fusion de origin/main).

## Fait
- route.spec.ts (content-gen/collaborateurs-pages) : `urlPhoto` attendu SANS `-l2` (interrupteur éteint).
- sitemaps/images-equipe.xml : test par défaut sans `-l2` ; nouveau cas avec `equipe.logo_photo` allumé (lecture simulée de `siteSetting`) qui attend `-l2`.
- Autres tests avec `l2-` (git grep) : déjà cohérents, ils testent l'adresse avec logo explicitement ; rien à changer.

## Réserve
Pas de cas « allumé » pour la liste du Studio : `construireListeStudio` (src/server/content-gen/**, fichier interdit) n'envoie jamais `avecLogo`, donc cette liste ne produit jamais `-l2`, interrupteur ou non. À trancher par Will si ce n'est pas voulu.

## Résultats réels
- vitest run src/app/api/content-gen src/app/sitemaps src/lib/equipe src/server/equipe src/app/equipe tests/unit/seo : 309 fichiers passés, 4504 tests passés, 0 échec.
- tsc --noEmit : vert. Prettier --check et ESLint des 2 fichiers : verts.
- Specs e2e concernées : aucune trouvée ; non jouées.
