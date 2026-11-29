VERDICT A CORRIGER sha=1c61c4aa (R1) : tests/bibliotheque-video/profils-effets-v4.test.ts — la promesse centrale de la fiche 28 (« chaque profil liste exactement les capacités de la matrice effet.* ») n'a AUCUN test et la branche n'ajoute aucun comportement ; les 2 tests de garde-fou bouclent sur un ensemble vide (aucune capacité effet.* n'existe) donc ne prouvent rien.

Tête vérifiée : 1c61c4aa282b… (conforme).

## Diff
- 1 seul fichier, +65 lignes : `tests/bibliotheque-video/profils-effets-v4.test.ts` (nouveau). Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Périmètre petit et cohérent avec le nom de branche.
- Aucun fichier de source touché : ni `noms.ts`, ni `profils.ts`, ni catalogue de capacités. Les « permissions effet.* dans les 8 profils » ne sont donc pas livrées.

## Exécution
- `npx vitest run tests/bibliotheque-video/` : 42 fichiers passés, 380 tests passés, 58 ignorés (déjà ignorés avant).
- `npx vitest run tests/bibliotheque-video/profils-effets-v4.test.ts` : 3/3 verts.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=6000`, sinon OOM) : erreurs uniquement sous `docs/formats/image-video/variete/prototypes/**` (préexistantes, hors diff) ; aucune dans le fichier touché.
- Mutations : non lancées (aucune source à muter). Par lecture : les tests 2 et 3 passeraient quel que soit le contenu des profils tant qu'aucun id ne commence par `effet.`.

## Défauts
1. **Comportement central sans test** : l'égalité « capacités effet.* du profil == matrice par générateur » n'est testée nulle part. Le fichier l'admet (en-tête : « reste à écrire »).
2. **Affirmation fausse dans le commentaire d'en-tête** : « aucune arborescence `effets/` n'existe sous `src/` ». Elle existe : `src/briques/rythme-video/effets/` contient `catalogue.ts` et `contrat.ts` (fiches 01/02). Seul `par-generateur.ts` manque (absent de master et de la branche).
3. **Référence morte** : l'en-tête renvoie à « RESTE.md, à la racine » ; ce fichier n'existe ni sur la branche ni sur master, et n'est pas dans le diff.

## REMARQUES NON BLOQUANTES :
- Le 1er test (les 8 profils exacts) est le seul qui prouve quelque chose ; il est cohérent avec `PROFILS_DU_CODE`.
- Ajouter une sentinelle qui échoue si une famille `effet` apparaît dans `FamilleCapacite`/le catalogue sans que la matrice soit testée, pour que le garde-fou vide ne reste pas vert en silence.

## Pour passer à OK
Soit livrer `par-generateur.ts` + les identifiants `effet.*` (noms, catalogue, profils) avec le test d'égalité par profil, soit retirer la promesse de la fiche 28 de cette branche et corriger le commentaire (points 2 et 3) en nommant ce qui reste hors périmètre.
