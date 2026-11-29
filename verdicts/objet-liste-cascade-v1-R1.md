VERDICT OK sha=d883a8d9 (R1) — 2 fichiers (liste-cascade.tsx +278, liste-cascade.test.ts +367), vitest liste-cascade 24/24 verts, tsc : 0 erreur dans les fichiers touchés, 6 mutations dont 5 tuées (1 survivante : ton « accent » de la ligne cochée)

Tête vérifiée : d883a8d9d2ba27019d5cca71da5932fa0661b80a (conforme, pas de « TÊTE CHANGÉE »).

## Périmètre

- `git diff --stat origin/master...origin/video/objet-liste-cascade-v1` : uniquement `src/briques/motion/petits-objets/liste-cascade.tsx` et `tests/briques/motion/liste-cascade.test.ts`. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Diff petit et cohérent avec le nom de la branche. Aucun test de master modifié ni élargi (pas de fiche fournie).
- Pièce non inscrite : le test relit `index.ts`, `registre.ts`, `regles.ts`, `objets-inscrits.ts`, `toiles.ts` et vérifie qu'aucun ne la nomme.

## Vérifications

- `npx vitest run tests/briques/motion/liste-cascade.test.ts` : 24 tests passés.
- `npx tsc --noEmit -p .` : aucune erreur sur `liste-cascade*`. Les erreurs restantes (`remotion`, `motion/react`, `RouteContext`, `LayoutProps`) sont dues à mon environnement : `pnpm install` impossible (magasin en lecture seule), j'ai réutilisé le `node_modules` d'un autre dépôt. Elles n'ont aucun lien avec ce diff. Je n'ai donc pas pu comparer à un `tsc` de référence sur master : « aucune erreur neuve » n'est établi que pour les fichiers touchés.
- Mutations (appliquées puis restaurées, aucune modification du Studio) :
  - seuil 2 colonnes `>= 4` → `>= 5` : tuée (3 échecs)
  - décalage cascade `3` → `2` : tuée
  - ordre des instants `<` → `<=` : tuée
  - limite de mots `MOTS_MAX` → `MOTS_MAX + 1` : tuée (2 échecs)
  - descente `0,8` → `0,5` : tuée
  - ton de la ligne cochée `accent` → `neutre` : SURVIT

## Comportements → tests nommés

- Contrat/valider (2 à 5 lignes, 4 mots, vide, choisie, instants) : « valider ne lève jamais… », « 2 à 5 lignes… », « la limite de 4 mots… », « choisie : 0 et n-1… », « instants égaux acceptés… ».
- Entrée au mot / cascade 3 images / répartition égale : « chaque ligne entre à l'instant du mot… », « les instants de mots commandent aussi en cascade », « cascade sans instants : descente décalée de 3 images par ligne », « sans instants, construite répartit également… ».
- Disposition 1/2 colonnes, tolérance 16:9, bornes, surface ≤ 0,6 : les 5 tests « fiche 20 disposition… ».
- Coche de fin en « construite » seulement, sortie 6 images, charte/Manrope/sans filtre, garde statique : présents et nommés.

## REMARQUES NON BLOQUANTES :

- Trou de test (mutation survivante) : aucun test n'affirme que la ligne cochée prend le ton « accent » (`liste-cascade.tsx`, `const tonLigne = i === coche ? "accent" : tonDemande`). Le test « couleurs de la charte » accepte n'importe quel ton permis. À ajouter : comparer le `stroke` du cercle de la ligne `choisie` à `couleurDuTon("accent", fond)` et celui des autres lignes à `couleurDuTon(ton, fond)`.
- Le composant fige `TOILE` à 1600×900 : au rendu, 4 ou 5 lignes sont donc toujours en deux colonnes. La disposition « 1 colonne en 9:16 » n'est exercée que par la fonction pure `dispositionListe`, pas par le rendu. Cohérent avec `toile: TOILE` du contrat, mais à confirmer si le rendu doit un jour suivre la toile réelle.
- Le test « sortie en 6 images » dépend de la regex `<g opacity="1">` ; elle casserait au moindre changement de balisage sans que le comportement change.
- `taille` du texte (plancher 12, rapport 0,58 par caractère) et l'absence de débordement horizontal d'une ligne longue ne sont pas testés.
