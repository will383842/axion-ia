VERDICT OK sha=f0d69c50 (R1) — 5 fichiers (+734/-1) : pastille-montante.ts, PastilleMontante.tsx, PilePastilles.tsx, pastille-montante.test.ts, escalier.test.ts ; vitest 2 fichiers/38 tests verts ; tsc ciblé sur les 4 fichiers neufs sans erreur ; 4 mutations : 3 tuées, 1 équivalente

Tête vérifiée : f0d69c50b3c92ea29d270be1a27d8259737188a4 (pas de « TÊTE CHANGÉE »).

## Périmètre

- Diff `origin/master...origin/video/effet-pastilles-mot-v1` : 3 fichiers neufs (module pur + 2 composants), 1 test neuf, 1 test existant élargi. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret.
- Aucun fichier existant n'importe le module : `PASTILLES_MOT_ACTIF = false`, effet éteint.
- `escalier.test.ts` : la liste fermée des importeurs de `/escalier` est élargie exactement comme annoncé (ajout de `pastille-montante.ts`, ordre trié correct).

## Comportements et tests nommés

- Montée 0,3 s, départ caché une hauteur plus bas : « temps 0… », « avant le début… », « 0,3 s : la montée est finie ».
- Dépassement ≤ 6 % (position et échelle) : « pendant la montée : le dépassement ne dépasse jamais 6 % ».
- Sortie de 6 images, durées courtes, après la fin : « fin : la sortie dure 6 images… », « durées courtes… », « après la fin… ».
- Entrées illisibles (cadence, image, durée) : trois tests dédiés, états finis, jamais NaN.
- Pile : chaque marche au début de SON mot, 9:16 et 16:9, 6 lignes max, refus (<2, >6, ligne vide, débuts manquants, taille nulle, hors zone), 5 mots → null.
- Composants : couleurs de la charte seulement, Manrope, marche active en orange, 5 mots → rien.
- Gardes statiques : module pur (pas d'alias, React, Remotion, horloge, hasard, réseau).

## Mutations (sur le module, tests relancés puis fichier restauré)

- `image >= debut` → `>` (ligneActive) : tuée.
- `sortieImages` 6 → 5 : tuée (2 tests).
- Retrait du plafond du dépassement : tuée.
- Plafond de lignes `n > 6` → `n > 7` : survit, mais équivalente en pratique car `geometrieEscalier` refuse déjà 7 lignes.

## Vérification de types

- `npx tsc --noEmit -p .` du projet entier : plante en mémoire (OOM, même avec 4 Go) sur ce poste, sans rapport avec le diff. À la place : tsc avec les options du projet sur les 4 fichiers neufs → 0 erreur.

REMARQUES NON BLOQUANTES :

- Aucun test ne fige directement le plafond « 6 lignes » du module (n > 6) indépendamment de `geometrieEscalier` ; ajouter un test qui isole cette garde.
- `echelleEscalier` est exposé par `pileAuTemps` mais non utilisé par le dessin ; vérifier dans la PR d'allumage que la taille par marche suffit.
- Lancer le `tsc` complet en CI ou sur un poste mieux doté pour confirmer « aucune erreur neuve » sur le projet entier.
