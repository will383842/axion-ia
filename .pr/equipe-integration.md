# Intégration équipe : besoin + ville, section Williams + sitemap, liens du hub

Fusionne en une seule branche (git merge, sans conflit) :

- `feat/equipe-seo-besoin-ville-v3`
- `feat/equipe-williams-sitemap-v4`
- `fix/equipe-liens-hub-fondateur-v3`

Bloquants de `verdict/revue-groupee-5` vérifiés sur le résultat fusionné :

- 3742 : un seul lien `/equipe` sur a-propos (texte « Toute l’équipe d’Axion-IA.com, fondée par … »).
- 3743 : `/fr/equipe/williams` est dans `cheminsPublicsFiche` (avant les extras), plus d'appel séparé ; test du chemin worker.
- 3751 : la purge `/api/og/equipe/<slug>` est conservée, `/sitemaps/equipe.xml` ajouté.
- 3732 : pas de FAQ client en double quand la FAQ locale existe ; aucun nom de famille exposé.

Contrôles : vitest (src/lib/equipe, src/components/equipe, equipe, a-propos, _llms, sitemaps) 148 fichiers / 1529 tests verts ; `image-bank:isolation-check` OK ; Prettier vert ; ESLint 0 erreur ; aucune photo ajoutée.
