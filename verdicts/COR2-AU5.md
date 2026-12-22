FAIT
Correction de la PR #4524 d'après REL2-AU5. Commit `cc5952b7`, `origin/main` fusionnée, aucune migration.
1. Bloquant corrigé : `effacerDefinitivement` note l'adresse actuelle et chaque ancienne adresse, même transaction, avant la suppression.
2. Page provisoire retirée puis redemandée sous une autre adresse : empreinte de l'ancienne notée si elle a été en ligne (307, jamais de renvoi vers la nouvelle).
3. Hub par type non servi (adresse actuelle ou ancienne, type désactivé compris) et page d'auteur désactivée : 307 comme sur `main`. Une panne de lecture remonte, jamais 404.
4. Commentaire périmé de `repli-fiche-regles.ts` corrigé.
**Limite** : sans migration, rien ne dit si un hub a déjà été en ligne ; un hub jamais ouvert répond donc 307, pas 404. E2E `equipe-hubs-type` et libellé console « Absent (renvoi vers le contact) » remis comme sur `main`.
**Reste** : une ancienne adresse déjà perdue (fiche effacée avant cette correction) n'est pas récupérable : 404.
**Vitest** : equipe, sitemaps, apporteurs-reseau (2 morceaux) 13 296 passés ; tests/unit/ci 2 331 ; 0 échec. Sans les corrections, 6 tests rougissent.
tsc : 0 erreur. ESLint : 0 erreur, 2 avertissements dans `personne.ts` (imports non touchés ici). Prettier : propre. E2E non jouées.
