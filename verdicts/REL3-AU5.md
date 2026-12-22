À CORRIGER
Relecture finale de la PR #4524, commit `cc5952b7`, contre `origin/main` (`b4ead635`). Un seul point bloquant.

**Bloquant : 308 vers la nouvelle adresse au lieu du 307.** `src/server/actions/equipe/collaborateurs.ts:605-607` : si la console change l'adresse d'une page provisoire déjà en ligne (ou retirée), l'ancienne entre dans `previousSlugs`. Tant que la page est visible, ou dès qu'elle est publiée, `src/lib/equipe/collaborateurs.ts:240` rend `deplace`, donc une redirection permanente vers la nouvelle adresse. Sur `main` : 307 vers le contact. Preuve : sonde non commitée sur `resoudreFicheEquipe` (`deplace` obtenu, `retire` attendu).
Correction : garder la condition `changementAdresse` seule et, si `aEteEnLigne(actuel)`, appeler `noterRedirection(tx, actuel.slug, "retrait")` dans la transaction, comme `page-equipe.ts:411` ; adapter le test `collaborateurs.spec.ts:570`. Si Will préfère le 308 ici, aucun code à changer.

**Vérifié**
- REL2-AU5 : tous les points corrigés ; seule limite, une fiche effacée avant la PR (irrécupérable).
- `effacerDefinitivement` : adresses notées dans la transaction, avant la suppression ; aucune suppression ajoutée.
- Panne de lecture : l'erreur remonte (fiche) ou 307 (`contact/`), jamais 404. Aucune migration, aucun interrupteur ; plans du site non touchés, hubs et console relus.
- Sans le correctif (sources de `main`), 22 tests rougissent.
**Tests** : vitest equipe et sitemaps 5 970, apporteurs-reseau 3 604 + 3 799 : 13 373 passés, 0 échec ; tsc 0 erreur ; eslint 0 erreur, 2 avertissements ; prettier propre. E2E non jouées.
**Non bloquant** : 308 déjà présents sur `main` pour un changement de ville (D4, D10), inchangés ; hub jamais ouvert : 307 (faute de trace) ; secret d'empreinte absent : une adresse effacée répond 404 (limite antérieure).
