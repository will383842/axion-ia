VERDICT OK sha=db328945 (R1) — 3 fichiers (+759, tous neufs : capture-sur-flou.ts, CaptureSurFlou.tsx, capture-sur-flou.test.ts), 36/36 tests verts, tsc 175 erreurs identiques à master (0 dans les fichiers touchés), 4 mutations toutes tuées

Tête vérifiée : db3289455d2f5cf26573263bfb80a0bd50a2d060 (pas de « TÊTE CHANGÉE »).

- Périmètre : aucun fichier sous .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret ; aucun test existant de master modifié (rien à élargir côté diff). Effet neuf, interrupteur CAPTURE_FOND_FLOU_ACTIF = false, non branché (garde statique testée).
- Tests lancés : `npx vitest run tests/briques/motion/capture-sur-flou.test.ts` → 36 passés.
- tsc : `tsc --noEmit -p .` (tas 6 Go) → 175 erreurs sur la branche ET sur origin/master, aucune dans les fichiers touchés : aucune erreur neuve.
- Mutations (appliquées puis restaurées, arbre propre) : `L > H` → `L >= H` (1 test rouge), FLOU_MAX_PX 12 → 14 (2 rouges), ECHELLE_DEPART 0,92 → 0,9 (5 rouges), signe du décalage d'ombre inversé (3 rouges).
- Promesses → tests nommés : interrupteur éteint, entrée 8 images / 0,92→1, plafonds 80 %/90 % en paysage/portrait/carré, ombre = seconde forme décalée sans filtre, flou ≤ 12 px et assombrissement ≤ 0,6, valeur 0 conservée, repli ratio inconnu et clés héritées, dimensions non finies sans NaN, composant (rien sans src ni avis, deux copies, flou sur le fond seulement, géométrie rendue, avis délégué à CarteAvisClient avec le ratio de la vidéo), gardes de pureté.

REMARQUES NON BLOQUANTES :

- Aucune fiche fournie : les promesses ont été jugées sur le diff seul ; la fidélité aux chiffres de la fiche (ex. 0,012 de décalage, opacité 0,35 de l'ombre) n'est pas vérifiable ici.
- L'opacité 0,35 de l'ombre et le `scale(1.06)` du fond flou sont codés en dur dans le composant ; un test qui les fige serait un plus.
- `pnpm install` a dû utiliser `--store-dir` hors du magasin en lecture seule et `--ignore-scripts` ; le lockfile n'a pas été modifié.
