# FAIT — PR #4267, tête b127e697

Correctifs du croisement « textes » (lot 2), PR en brouillon.

- Constat 1 : le délai de rapport restait dans la trame d'échange apporteur seulement ; retiré. Les autres fichiers du lot étaient déjà propres sur `main`. Test de garde ajouté (`tests/unit/ci/textes-visibles-nom-et-delai.spec.ts`).
- Constat 3 : « Axion-IA.com » dans les e-mails apporteur, l'espace et le dossier ; garde étendue à `apporteur-*` et `src/app/apporteur`. Noms de fichiers joints inchangés.
- Constat 4 : formules reprises (`vsl-apporteur.ts`, `commission-publique.ts`).
- Constat 5 : `contact-confirmed.tsx` corrigé. `demande-appel.tsx:166` NON touché (modifié par #4235) : à corriger après sa fusion.
- Constats 2, 6, 7 : non touchés, comme demandé. Aucun fichier modifié par #4229, #4230, #4231 ou #4235.

Tests : tsc vert ; prettier et eslint verts ; garde nouvelle verte, et rouge quand on remet une ancienne formule ; 6 + 46 + 88 tests ciblés verts après mise à jour des tests citant les anciens textes.
Non joué : `vitest related` complet (trop long sur ce bac à sable, arrêté) et le dossier `tests/unit/ci` entier.
