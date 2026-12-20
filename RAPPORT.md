# Rapport : logo l2 partout

- PR : #4295 (brouillon), base = branche de #4247 (non fusionnée à l'heure du lot). Tête : `9ac16cf385`.
- Interrupteur lu une fois puis passé : contrôle de publication, hub et hub par type (+ leurs lecteurs : carte, hubs-type-lecture, console des types, page /fr/equipe), llms collaborateurs, image de partage, kit réseaux (personne), liste studio (+ route).
- Non modifiés volontairement : appels sans photo (visibilité, zone, section Williams, contact, sitemap-index qui teste seulement le préfixe), purges et redirections (les deux formes).
- Tests : vitest sur src/lib/equipe, src/server/equipe, src/app/equipe, tests/unit/ci, tests/unit/seo, content-gen/pages-collaborateurs, _llms, src/app/api, supports réseaux : 704 fichiers verts, 8647 tests verts. tsc propre, Prettier propre, ESLint 0 erreur (2 avertissements anciens). Garde essayée : retirer l'option dans le contrôle fait rougir les 3 nouveaux tests.
- E2E : aucune spec ne vise ces changements ; non jouées. Les suites a11y, rate-limit, limites-connexion et e2e-harness n'ont pas été rejouées isolément.
