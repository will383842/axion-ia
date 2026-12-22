# LOCAL-5 : claude/local-google remise à jour sur main

Fusion de origin/main (socle fusionné) dans la branche, sans rebase. Commit f261ea032.

## Fichiers en conflit et résolution
- `fiche-departement/controle.ts`, `domaines.ts`, `schema.ts`, `stockage.ts` (ajout des deux côtés) : version de main reprise en entier. La branche n'y apportait que l'ancien socle.
- `interrupteurs.ts` : version de main (clé, libellés, prérequis en liste). La clé d'indexation des pages génériques existe déjà côté main.
- `__tests__/interrupteurs.spec.ts` : version de main.
- `console/interrupteurs-registre.ts` : la clé « pages génériques dans Google » est retirée des clés non branchées, car la branche la lit désormais (`generiquesIndexables()`, éteint par défaut).

Apport propre de la branche conservé : `generiquesIndexables()`, indexation et plan du site des pages génériques derrière l'interrupteur éteint par défaut.

## Vérifications
- `prisma generate` : fait.
- vitest : `src/server/equipe`, `src/server/seo-pilotage/lecture-unique`, `src/components/equipe`, `src/app/sitemaps/equipe.xml`, `src/app/[locale]/equipe` (234 fichiers, 2947 tests verts), plus `src/lib/equipe` et `src/features/apporteurs-reseau/console` (116 fichiers, 1695 tests verts).
- `tsc --noEmit -p .` : sans erreur.
- `costLedger.groupBy/aggregate` hors `lecture-unique/depenses.ts` : des occurrences existent déjà sur main (content-gen, file de qualité) ; aucune n'est introduite par cette branche.
- Push sans option de force.
