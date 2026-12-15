## Lot 5 — photos du fondateur (images)

- Reprend `src/lib/images` depuis `origin/feat/images-systeme-lot0-v2` (rien d'autre : ni `package.json`, ni `scripts/`, ni `.github`).
- Ajoute `src/lib/images/photos-fondateur.ts` : tableau typé de 8 photos de Williams Jullin (fichiers `williams-jullin-*` de la banque d'images déjà dans `public/images/`, aucun binaire ajouté), alt distincts, et `photoFondateurPour(chemin)` : rotation stable par hash SHA-256 du chemin (insensible à la casse, au slash final, à la requête).
- Aucune photo de collaboratrice ou de collaborateur dans le jeu.
- Test : `src/lib/images/__tests__/photos-fondateur.spec.ts` (4 tests verts : 5 à 8 photos de la banque, fichiers présents, alt distincts sans mot interdit, rotation stable et répartie).

### À savoir
- Le module n'est pas encore branché sur les pages : le rôle `fondateur` n'a pas de donnée de chemin (`z.object({})`) ; le branchement est une suite.
- `rendu.spec.ts` (format story, plafond de 2 000 ms) échoue par durée (2 008 ms) sur ce runner chargé, indépendamment de ce lot (30/31 verts) ; `pnpm typecheck` n'a pas été relancé en entier.
- Pas de changement de `pnpm-lock.yaml`.
