BON
Relecture finale de la PR #4524, commit `04d8051e` (branche réelle `claude/au5-equipe-404`), contre `origin/main` (fusion sans conflit). Aucun point bloquant.

**Point bloquant de REL3 : corrigé.** `src/server/actions/equipe/collaborateurs.ts:604` et `:626-628` : `previousSlugs` seulement pour un changement de ville ; l'ancienne adresse d'une page provisoire changée à la main est notée par empreinte, dans la transaction et après le contrôle de concurrence.

**Vérifié** (sonde non commitée : action de console puis `resoudreFicheEquipe`, base simulée)

- Provisoire en ligne ou retirée, adresse changée : 307 vers le contact, y compris après publication de la fiche. Jamais en ligne : 404.
- Changement de ville D10 : renvoi vers la nouvelle adresse comme sur `main`, aucune empreinte ; fiche retirée ensuite : 307.
- Effacement définitif : adresse actuelle (si elle a été en ligne) et `previousSlugs` notées avant la suppression.
- Plans du site : code non touché, tests verts. Aucune migration.

**Les tests rougissent** : 2 sans le dernier correctif (action remise à `cc5952b7`) ; 23 avec les sources de `main`.

**Contrôles** : vitest equipe + sitemap : 487 fichiers, 6 182 passés ; apporteurs-reseau : 571 fichiers, 7 403 passés (certains fichiers comptent dans les deux passes) ; 0 échec. tsc 0 erreur ; eslint 0 erreur, 2 avertissements ; prettier propre. E2E non jouées.

**Non bloquant**

- 308 restants, déjà sur `main` : changement de ville (D10) et ville retirée d'une page provisoire (D4, `src/features/apporteurs-reseau/page-equipe.ts:414-435`). Prise au pied de la lettre, la règle « jamais 308 » les viserait aussi : à trancher par Will, hors de cette PR.
- `collaborateurs.ts:161` : une adresse abandonnée après mise en ligne reste réservée, même pour sa propre fiche. La console ne peut donc plus y revenir (« Ce slug est déjà pris »), ce que `main` permettait pour une page provisoire jamais retirée.
