Aucune correction produite : la PR #1757 (d79a0d71) n'a aucun check rouge (14 success, 2 skipped : « mesure » et « tests existants de la zone modifiée »).
Vérifié en local : `vitest run` des 2 tests de la branche (boucle-effet-v21r, boucle-tableau-rendu-v21u) = 13/13 verts ; aucune erreur `tsc` dans les fichiers touchés par la branche.
Seul écart : la branche a 62 commits de retard sur master (fusion à blanc sans conflit ; seul tests/segments-rendu/version-compositions.json se fusionne automatiquement), ce qui relève d'une mise à jour, pas d'une correction.
Rouges hérités non réparés : `tsc --noEmit` rend 154 erreurs préexistantes hors périmètre (ex. tests/image-video/alerte-guillemets.test.ts:40) ; rien d'inventé à modifier, donc pas de patch.
