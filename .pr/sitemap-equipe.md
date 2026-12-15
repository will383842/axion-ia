# Plan du site de l'équipe : /sitemaps/equipe.xml

- Nouvelle route `force-dynamic` `/sitemaps/equipe.xml` : fiches publiées et indexables (même filtre `membresIndexablesEquipe` que les autres plans), `lastmod` réel (`updatedAt`), Williams toujours présent, une adresse = une ligne. Base stub ou en panne : Williams seul.
- Ajoutée à `sitemap-index.xml` (toujours listée, `lastmod` = fiche la plus récente, jamais dans le futur).
- Revalidation à la mise en ligne d'une personne : `/sitemaps/equipe.xml` rejoint `/sitemap/pages.xml`, `images-equipe.xml` et `sitemap-index.xml` dans `revaliderPagesEquipeApresMiseEnLigne` et dans `cheminsPublicsFiche` (purge de l'edge).
- `roleCollaborateur()` remplace les rôles déduits à la main : légendes du plan des images (« Camille, Collaboratrice d'Axion-IA.com » ; neutre : « Collaboratrice ou collaborateur d'Axion-IA.com ») et texte « Par où commencer » du kit (« Je suis collaboratrice d'Axion-IA.com »).
- Tests multi-profils : féminin, masculin, neutre, hors France/prénom et ville longs, doublon, non indexable, stub, panne.

Non touchés : `LIBELLES_DURS_EXAMEN`, `src/content/legal.ts`. Aucun changement de dépendances ni de `pnpm-lock.yaml`.
Non modifié volontairement : `urlsSignalees` (IndexNow), hors périmètre.
