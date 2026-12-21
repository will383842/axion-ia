# Verdict PC-A1

PR : #4320 (brouillon), branche `claude/petites-corrections-a1`.

## Fait
1. E-mail A1 : « a accepté d'être rappelée » seulement si `rappelSouhaite === true` dans la charge ; sinon « n'a pas demandé à être rappelée par téléphone ». `emettreOffre` remonte `rappelSouhaite` depuis la ligne `TeamMemberDemande`. Nouveau test (échoue sans le correctif, vérifié).
2. `fiche-pdf-primitives.tsx` : « 8 mm » → 5,5 mm ; libellé du spec s08-s09-s11 corrigé.
3. `texte-avenant-2-11.ts` : commentaire « préparé, pas activé » remplacé par un texte exact (interrupteur `APPORTEURS_CONTRAT_2_11`, cible n° 1 vs n° 2 dans `cible.ts`).
4. « 3 ans » : aucune incohérence mineure trouvée (textes de contrat, résumé d'avenant et garde `noticePorteTroisAns` concordent). Aucune logique de mise à l'écart à 3 ans dans le code recherché ; rien modifié.

## Tests
vitest ciblés (templates e-mail, equipe/demandes, relecture-au-depart.appel, supports s08-s09-s11, avenant) : 96 fichiers, 1519 tests verts. Prettier, ESLint, `tsc --noEmit` : OK.

## Réserves
- Les charges A1 déjà en file sans `rappelSouhaite` rendront la phrase « n'a pas demandé… » (choix sûr, pas de fausse affirmation).
- Le rattrapage passe par `emettreOffre` : couvert.
- Fichiers interdits (PR #4313, blog, `_layout`, Dockerfile, CI) non touchés.
