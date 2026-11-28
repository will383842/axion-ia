VERDICT A CORRIGER sha=2a8bdaf0 (R2) : tests/facecam/p03b-options-fournisseur.test.ts:21 — erreur tsc NEUVE TS7022 (`const fetch = (...) as typeof fetch` se référence elle-même et devient `any`) : renommer le double (ex. `const faux = (async (...) => {...}) as typeof globalThis.fetch; return { appels, fetch: faux };`) puis relancer `npx tsc --noEmit -p .` (zéro erreur neuve exigée).

## Contexte

- Relecteur R2 indépendant, lecture seule sur le Studio (`studio-axion-ia-public`), clone dans un répertoire temporaire.
- Tête vérifiée : `origin/video/P-03B-CLIENT-OPTIONS-v1` = `2a8bdaf05824b2278853fa6e790ba0878ffa7bb6` (préfixe 2a8bdaf0 conforme).
- Dépendances : `pnpm install --frozen-lockfile` (magasin pnpm local, `--ignore-scripts`), lockfile inchangé.

## Diff (`git diff --stat origin/master...origin/video/P-03B-CLIENT-OPTIONS-v1`)

- `src/fournisseurs/facecam/client.ts` +10 : deux champs facultatifs `imagesParSec?: number` et `normaliser?: boolean` dans `DemandeFacecam` (typage seul ; le corps reste `JSON.stringify(demande)`, donc un champ absent n'est pas émis).
- `src/fournisseurs/facecam/simulation.ts` +1 : commentaire seul.
- `tests/facecam/p03b-options-fournisseur.test.ts` +125 : 5 tests.
- Petit, cohérent avec le nom de la branche. Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret.

## Tests lancés

- `npx vitest run tests/facecam/` : 26 fichiers, 348 réussis, 3 ignorés, 0 échec.
- `npx tsc --noEmit -p .` : 158 erreurs sur la branche contre 157 sur `origin/master`. Comparaison triée des deux sorties : **une seule erreur neuve**, `tests/facecam/p03b-options-fournisseur.test.ts(21,9): error TS7022: 'fetch' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.` Les autres différences ne sont que l'ordre d'affichage des unions dans des erreurs déjà présentes sur master (`alerte-guillemets.test.ts:40`, `parcours-varies.test.ts:156`). C'est ce point qui bloque le verdict.

## Promesses ⇄ tests (noms de tests)

- Corps `/image` inchangé sans option → « sans option, le corps /image reste exactement celui d'avant » (comparaison à l'octet près).
- Corps `/son` inchangé sans option → « sans option, le corps /son reste exactement celui d'avant ».
- `imagesParSec` transmis → « avec imagesParSec: 30, le corps /image transmet le champ tel quel ».
- `normaliser: false` transmis → « avec normaliser: false, le corps /son transmet le champ tel quel (false n'est pas perdu) ».
- Simulation : accepte et ignore → « la simulation accepte les deux champs sans erreur et les ignore ».

## Mutations (5, toutes rouges, code remis ensuite, `git status` propre, rien poussé)

1. client : `JSON.stringify({ ...demande, imagesParSec: undefined })` → rouge (« avec imagesParSec: 30… »).
2. client : `normaliser: demande.normaliser || undefined` (false perdu) → rouge (« avec normaliser: false… »).
3. client : défaut `{ normaliser: true, ...demande }` injecté sur `/son` → rouge (« sans option, le corps /son… »).
4. simulation : lève une exception si `imagesParSec` est présent → rouge (« la simulation accepte… »).
5. simulation : recopie `normaliser` dans le résultat `son` → rouge (« la simulation accepte… »).

## Remarque non bloquante

- La JSDoc dit « Route `image` seulement » / « Route `son` seulement », mais rien ne l'impose : `soumettre("son", { …, imagesParSec: 30 })` est accepté par le type et transmis. C'est acceptable si c'est voulu (transmission telle quelle), mais il faudrait soit le dire, soit le typer par route dans un lot ultérieur.
