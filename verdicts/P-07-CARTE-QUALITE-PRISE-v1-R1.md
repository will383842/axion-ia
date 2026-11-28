VERDICT OK sha=d069795a (R1) — 5 fichiers neufs sous src/briques/qualite-prise + tests/briques/qualite-prise ; vitest 35/35 ; tsc sans erreur neuve ; eslint propre ; 24/24 mutations tuées

## Contrôles

- Tête vérifiée : `d069795acb08ccf154dffbf908cbc9aa7901fd4e` (origin/video/P-07-CARTE-QUALITE-PRISE-v1).
- `git diff --stat origin/master...` : 5 fichiers, +709, tous neufs (`evaluer.ts`, `index.ts`, `seuils.ts`, `types.ts`, `tests/briques/qualite-prise/evaluer.test.ts`). Rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Aucun autre fichier du dépôt n'importe la brique : pas de régression possible ailleurs.
- `npx vitest run tests/briques/qualite-prise` : 1 fichier, 35 tests, tous verts.
- `npx tsc --noEmit -p .` (heap 8 Go, le défaut fait un OOM) : 155 erreurs sur la branche, 157 sur `origin/master` actuel ; les erreurs de la branche sont un sous-ensemble de celles de master (écart dû à master qui a avancé depuis la base de fusion), **aucune** dans `qualite-prise`.
- `npx eslint src/briques/qualite-prise tests/briques/qualite-prise` : aucune sortie.

## Mutations (24, toutes tuées)

Bornes inversées (`<`↔`<=`, `>`↔`>=`) sur luminosité min/max, bruit visage, couleur peau 3 et 4, sonie bonne / moyenne basse / moyenne haute, crête, bruit de fond, yeux min/max ; retrait de `MARGE_ERREUR_CALCUL` et marge portée à 0,02 ; `Math.abs` retiré ; `centreX`→`centreY` pour le cadrage ; branche HDR `false` retirée ; `Number.isFinite` retiré ; priorité « à améliorer » sur « à peaufiner » ; pluriels (`> 1` → `> 0`) des deux résumés ; résumé « aucune mesure » neutralisé ; garde d'entrée non-objet retirée ; ordre de `CLES_CRITERES` permuté.

## Promesses ↔ tests nommés

- Avis jamais bloquant : « rend un avis utilisable, jamais un refus, même quand tout est à améliorer ».
- Jamais d'exception, critère « non-mesure » : « ne lève jamais pour NaN ou Infinity… », « ne lève pas pour null, undefined, 3, « x » ou []… », « rend le résumé de repli « aucune mesure exploitable » si la lecture de l'entrée lève ».
- Chaque seuil a son test de borne nommé (luminosité, bruit visage, couleur peau 3/4, sonie -20/-16/-13/-11, crête -1, bruit de fond -50, cadrage 0,15, yeux 0,25-0,45, HDR) et chaque conseil son texte figé.
- Vouvoiement : « vouvoie dans tous les conseils et ne tutoie jamais ».
- Résumé : sept tests nommés (aucune mesure, bonne qualité ×2, singulier/pluriel pour « à améliorer » et « à peaufiner », priorité).

## Remarques non bloquantes

- `index.ts` exporte l'alias `evaluer` sans test qui l'importe sous ce nom.
- `visage.largeur` est requis dans le type mais n'alimente aucun critère.
- `evaluer.ts`, repli `catch` : `[...criteres]` copie inutilement un tableau neuf.
- Aucune fiche fournie (dépôt des plans privé) : la conformité aux tests de master « à figer » n'a pas pu être vérifiée ; aucun test de master n'est touché par le diff.
