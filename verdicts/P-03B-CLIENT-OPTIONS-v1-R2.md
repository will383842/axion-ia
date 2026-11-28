VERDICT OK sha=1fa3a01c (R2) — client.ts(+10, types seuls) simulation.ts(+1 commentaire) p03b-options-fournisseur.test.ts(+125, 5 tests verts) ; vitest tests/facecam 348 ok/3 skip ; tsc sans erreur neuve (157=157 vs master) ; 5 mutations, 5 rouges
Relecteur : R2 (indépendant). Dépôt : will383842/studio-axion-ia-public, branche video/P-03B-CLIENT-OPTIONS-v1.
Tête vérifiée : 1fa3a01c2a396b49bd6e40da223b02ef330dfe6c (inchangée).

## Périmètre du diff (origin/master...branche)
- src/fournisseurs/facecam/client.ts : +10 — deux champs facultatifs typés dans `DemandeFacecam` (`imagesParSec?: number`, `normaliser?: boolean`).
  Aucune ligne exécutable : `soumettre` faisait déjà `JSON.stringify(demande)`, donc le champ n'apparaît dans le corps que s'il est fourni.
- src/fournisseurs/facecam/simulation.ts : +1 commentaire (les options sont acceptées puis ignorées).
- tests/facecam/p03b-options-fournisseur.test.ts : +125, nouveau.
- Rien sous .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Le diff est petit et colle au nom de la branche.

## Preuves lancées
- `pnpm install --frozen-lockfile` (magasin local, `--ignore-scripts`) : OK.
- `npx vitest run tests/facecam/` : 26 fichiers, 348 réussis, 3 ignorés, 0 échec. Fichier P-03b seul : 5/5.
- `npx tsc --noEmit -p .` (NODE_OPTIONS=--max-old-space-size=6144 ; sans ça, tsc plante faute de mémoire) :
  157 erreurs sur la branche, 157 sur origin/master. Les deux seules lignes qui diffèrent (tests/image-video/alerte-guillemets.test.ts:40,
  parcours-varies.test.ts:156) ne changent que par l'ordre d'affichage des unions. Aucune erreur dans client.ts, simulation.ts ni dans le test P-03b.

## Une promesse, un test
- corps /image sans option inchangé, à l'octet près → « sans option, le corps /image reste exactement celui d'avant »
- corps /son sans option inchangé, à l'octet près → « sans option, le corps /son reste exactement celui d'avant »
- imagesParSec transmis → « avec imagesParSec: 30, le corps /image transmet le champ tel quel »
- normaliser:false transmis et non perdu → « avec normaliser: false, … (false n'est pas perdu) »
- la simulation accepte puis ignore → « la simulation accepte les deux champs sans erreur et les ignore »

## Mutations (toutes remises en place, aucune poussée ; `git status` vide après coup)
1. client.ts `soumettre` : corps reconstruit sans les options → 2 rouges (imagesParSec, normaliser).
2. client.ts : `normaliser: demande.normaliser || undefined` (perd false) → 1 rouge (normaliser:false).
3. client.ts : `imagesParSec: demande.imagesParSec ?? null` toujours ajouté → 3 rouges (les deux corps sans option, et normaliser).
4. simulation.ts `suivre` : recopie les options dans le résultat → 1 rouge (simulation ignore).
5. simulation.ts `soumettre` : lève une erreur si une option est présente → 1 rouge (simulation accepte).

## Remarques (non bloquantes)
- « Route `image` seulement » et « Route `son` seulement » sont écrits en commentaire mais aucun code ne les fait respecter : un `imagesParSec`
  passé à /son partirait quand même dans le corps. Rien dans le diff ni dans les tests ne promet le contraire. Si le conteneur rejette les champs
  inconnus, il faudra une garde par route (avec son test) au moment où un appelant s'en servira.
- Aucune validation de `imagesParSec` : NaN ou Infinity deviendraient `null` dans le JSON. Cas hors de ce qui est promis ici.
- Aucun appelant n'utilise encore ces champs (vérifié par grep dans src/). C'est cohérent avec une branche « CLIENT-OPTIONS ».
