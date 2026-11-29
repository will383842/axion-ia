VERDICT OK sha=886bd19e (R1) — 3 fichiers neufs (+901 lignes : eventail-cartes.ts, EventailCartes.tsx, eventail-cartes.test.ts), vitest 43/43, tsc sans erreur neuve, 4 mutations sur 5 tuées

REMARQUES NON BLOQUANTES :

- Mutation survivante : retirer `brut.length > 1 ? brut : []` (eventail-cartes.ts, filtre « un seul écho = aucun déplacement ») ne fait échouer aucun test. Ajouter un test qui fixe ce cas limite (écho unique → `echos` vide).
- Aucun fichier de tests existant n'est modifié par la branche : rien à « élargir » côté master ; aucune fiche fournie, donc promesses vérifiées sur les commentaires de tête du code.

Détails :

- Tête vérifiée : 886bd19e5e18bf0eff36b79d4518ab9d8254bf75 (conforme).
- Périmètre : seulement `src/briques/motion/ecrans-couverture/eventail-cartes.ts`, `studio-rendu/compositions/commune/ecrans-couverture/EventailCartes.tsx`, `tests/briques/motion/eventail-cartes.test.ts`. Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Cohérent avec le nom de la branche.
- Interrupteur `EVENTAIL_CARTES_ACTIF = false` : brique non branchée, aucune modification de fichier existant, donc pas de régression possible sur l'existant.
- Tests : `npx vitest run tests/briques/motion/eventail-cartes.test.ts` → 43 passés. Promesses couvertes par un test nommé : bornes 2-4 / null (hors bornes, toile inexploitable), ratio 9:16, angles symétriques ≤ 12°, chevauchement 20-35 %, surface ≤ 70 % (16:9) / ≤ 85 % (9:16), zone sûre, ouverture 0,4 s, décalage 3 images, échos seulement pendant l'ouverture (bornes exactes), déterminisme/pureté, composant (une OffthreadVideo muette par carte, trimBefore, src absente, filtre blur sans copie vidéo).
- Mutations (restaurées ensuite) : DECALAGE_IMAGES 3→2 (2 échecs), CHEVAUCHEMENT 0,28→0,4 (7), ANGLE_MAX_DEG 12→14 (2), DUREE_OUVERTURE 0,4→0,5 (1) tuées ; filtre d'écho unique : survit (voir remarque).
- `tsc --noEmit -p .` (heap 6 Go) : 175 erreurs, toutes préexistantes dans d'autres fichiers (docs/…/prototypes, tests/zernio…) ; aucune ne vise les 3 fichiers de la branche.
- Dépendances installées avec `pnpm install --frozen-lockfile --store-dir <tmp> --ignore-scripts` (le magasin par défaut est en lecture seule).
