VERDICT OK sha=85291246 (R1) — 2 fichiers (chaine-v4.ts +29/-1, tests/facecam/p04a-ameliorer-prise.test.ts +174), 7/7 tests P-04a verts, 6 mutations toutes tuées, tsc sans erreur neuve (193 lignes identiques à master), 42 fichiers important chaine-v4 : mêmes 6 échecs que master

Tête vérifiée : 852912462e71f26c570ba8791df4d08b369ae887 (conforme, pas de « TÊTE CHANGÉE »).

## Périmètre du diff

- `src/moteurs/montage-facecam-animee/chaine-v4.ts` : champ `demande.ameliorerPrise?`, état `amelioration?: {priseCle}|null`, outil `ameliorer?()`, un bloc au pas « rendu ».
- `tests/facecam/p04a-ameliorer-prise.test.ts` : nouveau.
- Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Petit et cohérent avec le nom de la branche. Aucun test existant de master n'est modifié.

## Comportement et preuve (test nommé)

- Éteint = identique (option absente / fausse) : « option absente… clé BRUTE, `ameliorer` jamais appelée », « option fausse : identique ».
- Méthode absente, option vraie : « aucune retouche possible : `rendre` reçoit la clé BRUTE ».
- Allumé : « appelle `ameliorer` UNE fois, garde la clé retouchée, puis `rendre` la reçoit » (appelId exact, un pas = une étape).
- null / exception : deux tests, prise brute, pas d'échec, une seule demande (`null` gardé, donc pas redemandé).
- Reprise : « EnCours au rendu puis reprise : `ameliorer` n'est pas rappelée ».

## Mutations (sur chaque, les tests P-04a rougissent)

1. retrait du test `ameliorerPrise === true` : 2 échecs
2. `=== undefined` → `!etat.amelioration` (redemande après null) : 2 échecs
3. toujours la clé brute : 2 échecs
4. suppression du `catch` (relance l'erreur) : 1 échec
5. `null` → `undefined` dans l'état : 2 échecs
6. appelId modifié : 1 échec

## Vérifications

- `npx vitest run tests/facecam/p04a-ameliorer-prise.test.ts` : 7/7.
- 42 fichiers de tests important `chaine-v4` : 7 échecs au premier passage, 6 au second ; mêmes noms sur master et sur la branche (3 fichiers : panne-passagere-rendu, plan-scenes-generateurs/facecam-animee, retouche-chat/v4-inchange). Préexistants, aucun lien avec le diff. Environnement : `pnpm install` a dû se faire avec `--store-dir` local et `--ignore-scripts` (store en lecture seule) ; le paquet `remotion` est absent (même constat sur master). Un test de `panne-passagere-rendu` varie d'un passage à l'autre, sur master aussi.
- `tsc --noEmit` (heap 6 Go) : même nombre d'erreurs (193 lignes) sur master et sur la branche ; seul l'ordre des unions dans des messages de tests image-video diffère. Aucune erreur sur chaine-v4 ni sur le nouveau test.

## Remarques non bloquantes (à ne pas lire comme des corrections)

- Fiche non fournie : « les tests de master que la fiche dit figer sont-ils élargis » est invérifiable ici ; le diff ne touche aucun test existant, donc aucun n'est élargi par cette branche.
- `amelioration` n'est pas dans `CLES_PROJET_V4` (`projet-v4.ts:11`) : la clé retouchée n'est pas gardée dans le projet sauvegardé. Une reprise depuis le projet gardé (`etatRepriseAuRenduV4`) redemanderait donc la retouche. Cohérent avec « option éteinte » ; à trancher si une version de retouche doit réutiliser la prise déjà améliorée.
- Pas de test avec un `suffixe` non vide pour l'appelId (la mutation 6 n'est tuée que par le cas sans suffixe).
- `outils.ameliorer` n'est câblé nulle part dans ce diff (« fait ailleurs ») : l'option est inerte tant que l'appelant ne le fournit pas.
