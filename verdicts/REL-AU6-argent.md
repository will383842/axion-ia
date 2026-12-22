À CORRIGER

# Relecture AU6, angle argent et exactitude : `claude/au6-commission-partners` (PR #4531, commit 2551f831) contre `origin/main`

Le calcul d'UNE ligne est juste : il vient bien du moteur, ou la ligne part « à qualifier ». Mais sur un devis de formation à plusieurs lignes, la somme transmise peut être nettement inférieure au montant du moteur pour la commande. Ce n'est pas un écart d'arrondi, et rien dans le code ne le signale. Le canal est éteint : aucun montant n'est parti.

## Bloquant

1. `src/server/partners/payloads.ts:455` et `:547` : devis de formation à plusieurs lignes, écart non borné avec le moteur.
   Le moteur calcule le prorata de remise sur le HT de la commande ; ici, il est calculé et plafonné ligne par ligne. Deux cas rejoués avec `payloadDevisSigne`, comparés à `calculerCommissionSelonGrille` sur le total :
   - deux sessions du même palier, l'une sous le prix public, l'autre au-dessus : la ligne remisée est réduite, l'autre plafonnée. Le moteur rend le forfait plein pour les deux ;
   - une formation remisée et une ligne de frais : la formation est annoncée « calculée » avec un montant réduit. Le moteur compte les frais dans la base et rend davantage.

   L'écart suit la remise et peut atteindre une part importante du forfait. `verdicts/AU6.md` annonce « quelques centimes » : c'est vrai pour les activités au taux et pour les formations d'un même palier sans ligne au-dessus du prix public, faux dans ces deux cas.
   Correction, dans `payloadDevisSigne` (seul endroit qui voit toutes les lignes) : pour l'activité formation, si une ligne est sous son prix public ET qu'une autre ligne de montant non nul est au-dessus du sien ou n'a pas de prix public, passer les lignes de formation « à qualifier », sans montant. Le format ne change pas. Ajouter un test pour chacun des deux cas, qui compare au moteur sur le total.
   Écrire aussi dans l'en-tête de `commission.ts` la borne restante : un demi-centime par ligne, plus un demi-centime pour la commande. Elle n'est documentée nulle part dans le code. La verrouiller par un test.

## Secondaires

2. `src/server/partners/commission.ts:181` : seules les versions de contrat connues sont comparées. Si la version signée est inconnue, le moteur ne calcule rien et alerte ; ici un montant peut partir. L'événement ne connaît pas l'apporteur : à écrire dans l'en-tête et dans la liste des contrôles à faire côté Partners avant l'ouverture (même SIREN, protection, une commission par commande, avoirs).
3. `src/server/partners/commission.ts:125` : `grilleVersion` ne dépend que de `pricing.ts`. Les règles viennent maintenant du moteur : les montants changent avec cette PR, l'empreinte non. Sans effet tant que rien n'est parti ; avant l'ouverture, y inclure les constantes du moteur et un numéro de règle.
4. `src/server/partners/commission.ts:24` : « aucun cas ne rend zéro » est inexact. Une ligne offerte (prix nul) ou d'un montant infime sort « calculée » à zéro. Le moteur fait pareil et c'était déjà le cas avant : corriger le commentaire, ou bloquer la ligne nulle.
5. Une quantité fractionnaire de formation part désormais « à qualifier ». C'est prudent et correct, mais aucun test ne le fixe.

## Vérifié, point par point

1. Moteur : `regles.ts` n'est pas modifié. Sous `src/features`, seul un fichier de test change. Aucun montant côté apporteurs ne bouge.
2. Par type de prestation, à la ligne : audit et intégration égaux au moteur ; formations courtes égales au moteur (chaque palier, une ou plusieurs sessions, avec ou sans remise) ; individuel, site web, formation longue, Journée IA, activité absente, palier ou prix public non reconnu : « à qualifier », sans montant. 300 000 tirages au hasard sur les activités hors formation : aucun écart avec le moteur.
3. Base HT, arrondi au centime le plus proche comme le moteur, centimes entiers partout. Les formulaires de devis refusent les prix négatifs.
4. Contrat signé, récurrent (repère du catalogue, puis libellé), hors palier : bien « à qualifier ». Sur un devis d'intégration avec maintenance, seule la mise en service porte un montant.
5. Écart d'arrondi : borné pour les activités au taux (vérifié jusqu'à 10 lignes), **pas** pour les formations dans les cas du point 1 ; non documenté dans le code.
6. Format : mêmes champs, types et unités ; `contracts.v3.json` et les exemples ne changent pas ; le marqueur Journée IA est lu mais ne sort pas.
7. Canal éteint : ni lecture, ni file, ni réseau. Le verrou est la première instruction de chaque point d'entrée ; le test a un contre-témoin canal allumé.
8. Témoin : avec l'ancien `commission.ts`, 11 tests échouent, pour les bonnes raisons.

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- Vitest `src/server/partners` et `src/server/partners-sync` : 23 fichiers, 396 tests verts.
- Vitest `src/features/apporteurs-reseau`, fichiers commissions, règles, grilles, avoirs, passage quotidien et concordance : 77 fichiers, 1345 tests verts, 6 « todo ». Le reste du dossier (570 fichiers de test en tout) n'a pas été joué.
- `tsc --noEmit` : OK.
- `partners:inertie` et `partners:cliquet-ecrivains` : OK.
- Non joués : tests d'intégration (Postgres), E2E. La CI de ce commit est annulée ou sautée : elle ne prouve rien pour l'instant.
