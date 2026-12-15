# test(equipe): mineurs des PR #3720, #3708, #3713 et #3707

Branche : `test/mineurs-equipe-3720-3708-3713` (depuis `origin/main`).

## Ce qui change

- `sitemap-hub-equipe-lastmod.spec.ts` : la fiche `/fr/equipe/williams` doit apparaître exactement une fois (`toHaveLength(1)`), au lieu de « au plus une fois ».
- `Footer.tsx` : commentaire du lien « Rejoindre l'équipe » réécrit (il parlait de « réseau d'apporteurs » et d'« indépendant », ce que le pied ne dit plus depuis #3720).
- `hubs-type-lecture.ts` : en-tête de module complété (fil d'Ariane des fiches via `hubDuMembre`, purge des fiches du type).
- Changement d'adresse d'une collaboratrice ou d'un collaborateur : les `extras` (hub de l'ancien type, zones ancienne et nouvelle) ne partent plus qu'avec le premier appel de revalidation, plus deux fois. Test ajouté (échoue sans le correctif).
- Tests renforcés (assertions précises au lieu de `toBeTruthy`/`toBeDefined`) : région de la fiche v2 (3713), liens contact et appel du héros et ordre du pied (3707), nœud `affiliation` du JSON-LD.

## À vérifier

- La consigne citait « hubs-type-lecture.ts vers la ligne 701 » : ce fichier n'a que 208 lignes. Je n'ai trouvé aucun commentaire faux à cet endroit ; j'ai corrigé l'en-tête du module, le seul passage devenu incomplet. À confirmer si un autre fichier était visé.
- La consigne place le corps de PR « sur la branche chore/bilan-mineurs » : il est ici sur la branche de travail ci-dessus.
- `pnpm-lock.yaml` inchangé, aucune installation lancée.

## Tests

Vitest vert : `src/server/actions/equipe`, `revalider.spec.ts`, `contact-final.spec.tsx`, `depuis-membre-v2.spec.ts`, `apporteur-vocabulaire-depuis.spec.ts`, `sitemap-hub-equipe-lastmod.spec.ts`. Prettier et ESLint verts sur les fichiers touchés.
